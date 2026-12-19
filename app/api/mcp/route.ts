import { NextRequest } from 'next/server';
import { createMcpServer } from '@/lib/mcp/gandeo-mcp-server';
import { createAdminClient } from '@/lib/supabase/admin';
import { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js';
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getEffectiveMcpAccessLevel, type McpAccessLevel } from '@/lib/mcp/mcp-access';
import { assertMcpAuthorization } from '@/lib/mcp/mcp-authorization';
import type { FarmRole } from '@/lib/domain/farms/farm.types';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit/rate-limit.service';

// === Custom Next.js SSE Transport ===
class NextSseTransport implements Transport {
  sessionId: string;
  onclose?: () => void;
  onerror?: (error: Error) => void;
  onmessage?: (message: JSONRPCMessage) => void;

  private controller: ReadableStreamDefaultController;

  constructor(sessionId: string, controller: ReadableStreamDefaultController) {
    this.sessionId = sessionId;
    this.controller = controller;
  }

  private started = false;

  async start() {
    if (this.started) return;
    this.started = true;
    // Emit the endpoint event so the client knows where to POST messages
    this.controller.enqueue(new TextEncoder().encode(`event: endpoint\ndata: /api/mcp?sessionId=${this.sessionId}\n\n`));
  }

  async send(message: JSONRPCMessage) {
    this.controller.enqueue(new TextEncoder().encode(`event: message\ndata: ${JSON.stringify(message)}\n\n`));
  }

  async close() {
    try {
      this.controller.close();
    } catch {
      // Ignore if already closed
    }
    this.onclose?.();
  }

  handlePostMessage(message: JSONRPCMessage) {
    if (this.onmessage) {
      this.onmessage(message);
    }
  }
}

// Global sessions map to keep track of active SSE connections
// This works in Next.js Serverless as long as the GET and POST hit the same container.
const activeSessions = new Map<string, {
  transport: NextSseTransport;
  server: McpServer;
  authorization: McpAuthorization;
}>();

function isJsonRpcMessage(message: unknown): message is JSONRPCMessage {
  return (
    typeof message === 'object' &&
    message !== null &&
    'jsonrpc' in message &&
    message.jsonrpc === '2.0'
  );
}

type McpAuthorization = {
  keyId: string;
  userId: string;
  farmId: string;
  effectiveAccessLevel: McpAccessLevel;
};

function rateLimitFailureResponse(error: unknown) {
  const message = error instanceof Error ? error.message : 'rate_limit_unavailable';

  if (message === 'rate_limited') {
    return new Response('Too Many Requests', { status: 429 });
  }

  return new Response('Service Unavailable', { status: 503 });
}

async function authenticate(req: NextRequest): Promise<McpAuthorization | null> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.split(' ')[1];
  
  const supabase = createAdminClient();
  const { createHash } = await import('crypto');
  const tokenHash = createHash('sha256').update(token).digest('hex');

  const { data: key } = await supabase
    .from('api_keys')
    .select('id, user_id, farm_id, access_level')
    .eq('token_hash', tokenHash)
    .single();

  if (!key) return null;

  const { data: membership } = await supabase
    .from('farm_members')
    .select('role')
    .eq('farm_id', key.farm_id)
    .eq('user_id', key.user_id)
    .maybeSingle();
  if (!membership) return null;

  const effectiveAccessLevel = getEffectiveMcpAccessLevel(
    membership.role as FarmRole,
    key.access_level as McpAccessLevel,
  );
  if (!effectiveAccessLevel) return null;

  try {
    await assertMcpAuthorization({ keyId: key.id, userId: key.user_id, farmId: key.farm_id, accessLevel: effectiveAccessLevel });
  } catch {
    return null;
  }

  supabase.from('api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', key.id).then();
  return {
    keyId: key.id,
    userId: key.user_id,
    farmId: key.farm_id,
    effectiveAccessLevel,
  };
}

export async function GET(req: NextRequest) {
  const auth = await authenticate(req);
  if (!auth) return new Response('Unauthorized', { status: 401 });

  try {
    await enforceRateLimit({
      action: 'mcp.connection',
      identifiers: [auth.keyId, getClientIp(req.headers)],
    });
  } catch (error) {
    return rateLimitFailureResponse(error);
  }

  const sessionId = crypto.randomUUID();

  let transportController: ReadableStreamDefaultController | null = null;
  const stream = new ReadableStream({
    start(controller) {
      transportController = controller;
    },
    cancel() {
      // Client disconnected
      const session = activeSessions.get(sessionId);
      if (session) {
        session.transport.close();
        activeSessions.delete(sessionId);
      }
    }
  });

  const transport = new NextSseTransport(sessionId, transportController!);
  const mcpServer = createMcpServer(auth.userId, auth.farmId, auth.effectiveAccessLevel, auth.keyId);
  
  // Connect the server to our custom transport
  await mcpServer.server.connect(transport);
  
  activeSessions.set(sessionId, { transport, server: mcpServer, authorization: auth });
  
  await transport.start();

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'private, no-store, no-transform',
      'X-Robots-Tag': 'noindex, nofollow',
      'Connection': 'keep-alive',
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await authenticate(req);
  if (!auth) return new Response('Unauthorized', { status: 401 });

  const sessionId = req.nextUrl.searchParams.get('sessionId');
  if (sessionId === null) {
    try {
      await enforceRateLimit({ action: 'mcp.request', identifiers: [auth.keyId, getClientIp(req.headers)] });
    } catch (error) {
      return rateLimitFailureResponse(error);
    }
    const { WebStandardStreamableHTTPServerTransport } = await import('@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js');
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: 256 * 1024,
    });
    const server = createMcpServer(auth.userId, auth.farmId, auth.effectiveAccessLevel, auth.keyId);
    try {
      await server.connect(transport);
      const response = await transport.handleRequest(req);
      response.headers.set('Cache-Control', 'private, no-store');
      response.headers.set('X-Robots-Tag', 'noindex, nofollow');
      return response;
    } finally {
      await server.close();
    }
  }
  if (!sessionId) {
    return new Response('Missing sessionId', { status: 400 });
  }

  const session = activeSessions.get(sessionId);
  if (!session) {
    return new Response('Session not found', { status: 404 });
  }

  if (
    session.authorization.keyId !== auth.keyId
    || session.authorization.userId !== auth.userId
    || session.authorization.farmId !== auth.farmId
    || session.authorization.effectiveAccessLevel !== auth.effectiveAccessLevel
  ) {
    await session.transport.close();
    activeSessions.delete(sessionId);
    return new Response('Authorization changed', { status: 401 });
  }

  try {
    await enforceRateLimit({
      action: 'mcp.request',
      identifiers: [auth.keyId, getClientIp(req.headers)],
    });
  } catch (error) {
    return rateLimitFailureResponse(error);
  }

  try {
    const contentLength = Number(req.headers.get('content-length') ?? 0);
    if (Number.isFinite(contentLength) && contentLength > 256 * 1024) {
      return new Response('Request Too Large', { status: 413 });
    }

    const messages: unknown = await req.json();
    if (JSON.stringify(messages).length > 256 * 1024) {
      return new Response('Request Too Large', { status: 413 });
    }
    
    // El cliente puede enviar un objeto o un array de objetos (batch)
    if (Array.isArray(messages)) {
      for (const msg of messages) {
        if (isJsonRpcMessage(msg)) {
          session.transport.handlePostMessage(msg);
        }
      }
    } else if (isJsonRpcMessage(messages)) {
      session.transport.handlePostMessage(messages);
    } else {
      return new Response('Invalid JSON-RPC message', { status: 400 });
    }

    return new Response('Accepted', { status: 202, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
  } catch (err) {
    console.error('Error handling POST message:', err);
    return new Response('Internal Server Error', { status: 500 });
  }
}
