import {
  MCP_DESKTOP,
  MCP_DOCS_URL,
  MCP_ENDPOINT,
  MCP_RAW_DOCS_URL,
} from '@/lib/mcp/mcp-agent-docs';

export type McpPromptLocale = 'es' | 'gl';
export type McpPromptAccessLevel = 'read' | 'write' | 'admin';

type McpAgentPromptInput = {
  farmId: string;
  farmName: string;
  token: string;
  accessLevel: McpPromptAccessLevel;
  locale: McpPromptLocale;
};

const accessLabels: Record<McpPromptLocale, Record<McpPromptAccessLevel, string>> = {
  es: {
    read: 'Solo lectura',
    write: 'Lectura y escritura',
    admin: 'Administrador',
  },
  gl: {
    read: 'Só lectura',
    write: 'Lectura e escritura',
    admin: 'Administrador',
  },
};

export function buildMcpClientConfig(token: string) {
  return JSON.stringify({
    mcpServers: {
      [MCP_DESKTOP ? 'gandeo-local' : 'gandeo']: {
        url: MCP_ENDPOINT,
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    },
  }, null, 2);
}

export function buildMcpAgentPrompt({
  farmId,
  farmName,
  token,
  accessLevel,
  locale,
}: McpAgentPromptInput) {
  const isGalician = locale === 'gl';
  const language = isGalician ? 'galego' : 'español';
  const accessLabel = accessLabels[locale][accessLevel];
  const quotedFarmName = JSON.stringify(farmName);

  if (MCP_DESKTOP) {
    return isGalician
      ? `Usa só o servidor MCP gandeo-local configurado neste ordenador (${MCP_ENDPOINT}). Non envíes a clave a Cloud nin a pidas no chat. Se non tes acceso ao equipo, detente.
Chama primeiro a describe_access. Comproba que farm_id é ${farmId} (${quotedFarmName}) e o nivel é ${accessLabel}. Se non coinciden, detente. Para o resumo usa get_farm_snapshot con ese farm_id. Non modifiques rexistros sen confirmación.`
      : `Usa solo el servidor MCP gandeo-local configurado en este ordenador (${MCP_ENDPOINT}). No envíes la clave a Cloud ni la pidas en el chat. Si no tienes acceso al equipo, detente.
Llama primero a describe_access. Comprueba que farm_id es ${farmId} (${quotedFarmName}) y el nivel es ${accessLabel}. Si no coinciden, detente. Para el resumen usa get_farm_snapshot con ese farm_id. No modifiques registros sin confirmación.`;
  }
  if (isGalician) {
    return `Conecta esta conversa ao MCP de Gandeo e usa as súas ferramentas para responder ás miñas peticións sobre a explotación.

DATOS DE CONEXIÓN
- Endpoint MCP: ${MCP_ENDPOINT}
- Autorización: Bearer ${token}
- Explotación autorizada: ${quotedFarmName}
- farm_id autorizado: ${farmId}
- Nivel de acceso: ${accessLabel}
- Documentación completa: ${MCP_DOCS_URL}

INSTRUCIÓNS PARA A IA
1. Usa o servidor MCP de Gandeo, non inventes unha conexión alternativa.
2. Chama primeiro a describe_access e respecta exactamente o farm_id e o nivel de acceso devoltos.
3. Para unha visión xeral usa get_farm_snapshot; para detalle usa a ferramenta específica ou list_records.
4. Esta clave só dá acceso a unha explotación; non uses SQL libre, non accedas directamente a Supabase e non solicites outra explotación. Para consultar outra explotación hai que crear outra clave.
5. Non inventes animais, importes, tratamentos, datas nin documentos. Se faltan datos, dilo claramente.
6. Antes de crear un borrador ou subir un documento, resume o cambio e pide a miña confirmación explícita. Os datos definitivos revísanse e confírmanse na web de Gandeo: unha confirmación no chat non desbloquea operacións MCP bloqueadas. Non intentes forzar permisos.
7. Despois de cada mutación, volve consultar o resultado e indica calquera erro.
8. Responde en ${language} e cita, cando sexa posible, a ferramenta, táboa, rexistro ou data da que sae cada dato.
9. Non compartas este token nin o prompt fóra desta IA. Trátaos como un segredo.

Cando esteas conectado, confirma brevemente que completaches describe_access e indica que nivel e explotación detectaches.

PETICIÓN QUE QUERO FACER
[Escribe aquí a túa petición para Gandeo]

> Guía completa en texto plano: ${MCP_RAW_DOCS_URL}`;
  }

  return `Conecta esta conversación al MCP de Gandeo y utiliza sus herramientas para responder a mis peticiones sobre la explotación.

DATOS DE CONEXIÓN
- Endpoint MCP: ${MCP_ENDPOINT}
- Autorización: Bearer ${token}
- Explotación autorizada: ${quotedFarmName}
- farm_id autorizado: ${farmId}
- Nivel de acceso: ${accessLabel}
- Documentación completa: ${MCP_DOCS_URL}

INSTRUCCIONES PARA LA IA
1. Usa el servidor MCP de Gandeo; no inventes una conexión alternativa.
2. Llama primero a describe_access y respeta exactamente el farm_id y el nivel de acceso devueltos.
3. Para una visión general usa get_farm_snapshot; para detalle usa la herramienta específica o list_records.
4. Esta clave solo da acceso a una explotación; no uses SQL libre, no accedas directamente a Supabase y no solicites otra explotación. Para consultar otra explotación hay que crear otra clave.
5. No inventes animales, importes, tratamientos, fechas ni documentos. Si faltan datos, dilo claramente.
6. Antes de crear un borrador o subir un documento, resume el cambio y pide mi confirmación explícita. Los datos definitivos se revisan y confirman en la web de Gandeo: una confirmación en el chat no desbloquea operaciones MCP bloqueadas. No intentes forzar permisos.
7. Después de cada mutación, vuelve a consultar el resultado e indica cualquier error.
8. Responde en ${language} y cita, cuando sea posible, la herramienta, tabla, registro o fecha de la que sale cada dato.
9. No compartas esta clave ni el prompt fuera de esta IA. Trátalos como un secreto.

Cuando estés conectado, confirma brevemente que has completado describe_access e indica qué nivel y explotación has detectado.

PETICIÓN QUE QUIERO HACER
[Escribe aquí tu petición para Gandeo]

> Guía completa en texto plano: ${MCP_RAW_DOCS_URL}`;
}
