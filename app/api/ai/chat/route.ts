import { createAdminClient } from '@/lib/supabase/admin';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { buildGandeoBotFarmContext } from '@/lib/ai/gandeo-bot-context';
import { buildGandeoBotNavigationPrompt } from '@/lib/ai/gandeo-bot-navigation';
import { getGandeoBotEarlyResponseCopy } from '@/lib/ai/gandeo-bot-copy';
import { desktopProfile, parsePersonalChat, personalChat } from '@/lib/ai/personal-chat';
import { getCurrentUserFarms, getFarmProductionSettings } from '@/lib/domain/farms/farm.service';
import { filterThinkingTags } from '@/lib/ai/ai-limits.service';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit/rate-limit.service';
import { buildGandeoBotSystemPrompt } from '@/lib/ai/gandeo-bot-prompt';
import { formatProfessionalBotResponse } from '@/lib/ai/gandeo-bot-response';
import { extractGandeoBotActionDraft } from '@/lib/ai/gandeo-bot-actions';
import { extractGandeoBotVisuals } from '@/lib/ai/gandeo-bot-visuals';
import { getPendingGandeoDrafts, prepareGandeoDraftBatch } from '@/lib/domain/gandeo/persisted-draft.service';
import { getFarmCapabilities } from '@/lib/domain/farms/farm-permissions';

export const maxDuration = 60;

const maxChatMessages = 30;
const maxChatMessageCharacters = 4_000;
const maxChatConversationCharacters = 24_000;
const supportEscalationMarker = '[[ESCALATE_SUPPORT]]';
const explicitSupportRequestPattern = /\b(hablar\s+con\s+(soporte|alguien)|soporte\s+humano|abrir\s+(un\s+)?ticket|contactar\s+con\s+el\s+equipo|escalar\s+(el\s+)?caso|falar\s+con\s+soporte|abrir\s+un\s+ticket)\b/i;

export async function GET(request: Request) {
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const farmId = new URL(request.url).searchParams.get('farmId') ?? '';
    const drafts = await getPendingGandeoDrafts(farmId);
    return NextResponse.json({ drafts }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return NextResponse.json({ error: 'drafts_unavailable' }, { status: 403 });
  }
}

function parseSupportEscalation(text: string) {
  const markedByAssistant = text.includes(supportEscalationMarker);
  return {
    required: markedByAssistant,
    content: text.replaceAll(supportEscalationMarker, '').trim(),
  };
}

type IncomingChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

type ChatRequestBody = {
  personal?: unknown;
  revision?: unknown;
  messages?: unknown;
  farmId?: unknown;
  locale?: unknown;
};

function isIncomingChatMessage(message: unknown): message is IncomingChatMessage {
  if (!message || typeof message !== 'object') {
    return false;
  }

  const candidate = message as Partial<Record<keyof IncomingChatMessage, unknown>>;

  return (
    (candidate.role === 'user' || candidate.role === 'assistant') &&
    typeof candidate.content === 'string' &&
    candidate.content.trim().length > 0
  );
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Internal Server Error';
}

function getTodayInMadrid() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getActionDraftFallback(locale: 'es' | 'gl', errorCode?: string) {
  const messages = {
    es: {
      invalid: 'No pude preparar el borrador con seguridad. Comprueba los datos y vuelve a indicármelos.',
      animal: 'No he encontrado un animal con ese nombre o crotal exacto en esta explotación. Indícame el crotal o el nombre tal como aparece en la ficha.',
      ambiguous: 'Ese nombre corresponde a más de un animal. Indícame el crotal para elegir el correcto.',
      sex: 'El animal indicado no tiene el sexo esperado para ese dato. Comprueba el crotal o el nombre.',
      date: 'La fecha no es válida o es futura. Indícame una fecha de parto o registro válida.',
      dateRange: 'Las fechas de entrada y salida no cuadran. Comprueba cuál debe quedar en la ficha.',
      medication: 'No he encontrado ese medicamento en esta explotación. Indícame el nombre tal como aparece en el listado o registra el tratamiento sin asociarlo a un medicamento.',
      medicationAmbiguous: 'Ese nombre coincide con más de un medicamento. Indícame cuál quieres asociar, tal como aparece en el listado.',
      lot: 'No he encontrado un lote activo con ese nombre exacto en esta explotación. Indícame el nombre tal como aparece en el listado.',
      lotAmbiguous: 'Ese nombre coincide con más de un lote activo. Indícame cuál quieres usar, tal como aparece en el listado.',
      product: 'No he encontrado ese producto de pienso en esta explotación. Indícame su nombre tal como aparece en el listado.',
      productAmbiguous: 'Ese nombre coincide con más de un producto de pienso. Indícame cuál quieres usar, tal como aparece en el listado.',
      contact: 'No he encontrado un contacto con ese nombre exacto en esta explotación. Indícame el nombre tal como aparece en la lista.',
      contactAmbiguous: 'Ese nombre coincide con más de un contacto. Indícame cuál quieres modificar, tal como aparece en la lista.',
      document: 'No he encontrado un documento con ese título o ID en esta explotación. Indícame el título tal como aparece en la lista.',
      documentAmbiguous: 'Ese título corresponde a varios documentos. Indícame el ID o el título que los distinga.',
      unit: 'No he encontrado esa unidad operativa en esta explotación. Indícame el nombre tal como aparece en Cuaderno.',
      unitAmbiguous: 'Ese nombre coincide con varias unidades operativas. Indícame cuál quieres usar.',
      pasture: 'No he encontrado esa parcela en esta explotación. Indícame el nombre tal como aparece en la lista.',
      pastureAmbiguous: 'Ese nombre coincide con varias parcelas. Indícame cuál quieres usar.',
      sector: 'No he encontrado ese sector dentro de la unidad operativa indicada. Comprueba su nombre.',
      sectorAmbiguous: 'Ese nombre coincide con varios sectores de la unidad operativa. Indícame cuál quieres usar.',
      feedPlan: 'No he encontrado ese plan de alimentación en esta explotación. Indícame el nombre tal como aparece en la lista.',
      feedPlanAmbiguous: 'Ese nombre coincide con varios planes de alimentación. Indícame cuál quieres usar.',
    },
    gl: {
      invalid: 'Non puiden preparar o borrador con seguridade. Comproba os datos e volve indicarmos.',
      animal: 'Non atopei un animal con ese nome ou crotal exacto nesta explotación. Indícame o crotal ou o nome tal como aparece na ficha.',
      ambiguous: 'Ese nome corresponde a máis dun animal. Indícame o crotal para escoller o correcto.',
      sex: 'O animal indicado non ten o sexo esperado para ese dato. Comproba o crotal ou o nome.',
      date: 'A data non é válida ou é futura. Indícame unha data de parto ou rexistro válida.',
      dateRange: 'As datas de entrada e saída non cadran. Comproba cal debe quedar na ficha.',
      medication: 'Non atopei ese medicamento nesta explotación. Indícame o nome tal como aparece na lista ou rexistra o tratamento sen asociar un medicamento.',
      medicationAmbiguous: 'Ese nome coincide con máis dun medicamento. Indícame cal queres asociar, tal como aparece na lista.',
      lot: 'Non atopei un lote activo con ese nome exacto nesta explotación. Indícame o nome tal como aparece na lista.',
      lotAmbiguous: 'Ese nome coincide con máis dun lote activo. Indícame cal queres usar, tal como aparece na lista.',
      product: 'Non atopei ese produto de penso nesta explotación. Indícame o seu nome tal como aparece na lista.',
      productAmbiguous: 'Ese nome coincide con máis dun produto de penso. Indícame cal queres usar, tal como aparece na lista.',
      contact: 'Non atopei un contacto con ese nome exacto nesta explotación. Indícame o nome tal como aparece na lista.',
      contactAmbiguous: 'Ese nome coincide con máis dun contacto. Indícame cal queres modificar, tal como aparece na lista.',
      document: 'Non atopei un documento con ese título ou ID nesta explotación. Indícame o título tal como aparece na lista.',
      documentAmbiguous: 'Ese título corresponde a varios documentos. Indícame o ID ou un título que os distinga.',
      unit: 'Non atopei esa unidade operativa nesta explotación. Indícame o nome tal como aparece no Caderno.',
      unitAmbiguous: 'Ese nome coincide con varias unidades operativas. Indícame cal queres usar.',
      pasture: 'Non atopei esa parcela nesta explotación. Indícame o nome tal como aparece na lista.',
      pastureAmbiguous: 'Ese nome coincide con varias parcelas. Indícame cal queres usar.',
      sector: 'Non atopei ese sector dentro da unidade operativa indicada. Comproba o nome.',
      sectorAmbiguous: 'Ese nome coincide con varios sectores da unidade operativa. Indícame cal queres usar.',
      feedPlan: 'Non atopei ese plan de alimentación nesta explotación. Indícame o nome tal como aparece na lista.',
      feedPlanAmbiguous: 'Ese nome coincide con varios plans de alimentación. Indícame cal queres usar.',
    },
  }[locale];

  if (errorCode === 'gandeo_action_animal_not_found') return messages.animal;
  if (errorCode === 'gandeo_action_animal_ambiguous') return messages.ambiguous;
  if (errorCode === 'gandeo_action_animal_sex_mismatch') return messages.sex;
  if (errorCode === 'gandeo_action_date_invalid') return messages.date;
  if (errorCode === 'gandeo_action_date_range_invalid') return messages.dateRange;
  if (errorCode === 'gandeo_action_medication_not_found') return messages.medication;
  if (errorCode === 'gandeo_action_medication_ambiguous') return messages.medicationAmbiguous;
  if (errorCode === 'gandeo_action_lot_not_found') return messages.lot;
  if (errorCode === 'gandeo_action_lot_ambiguous') return messages.lotAmbiguous;
  if (errorCode === 'gandeo_action_feed_product_not_found') return messages.product;
  if (errorCode === 'gandeo_action_feed_product_ambiguous') return messages.productAmbiguous;
  if (errorCode === 'gandeo_action_contact_not_found') return messages.contact;
  if (errorCode === 'gandeo_action_contact_ambiguous') return messages.contactAmbiguous;
  if (errorCode === 'gandeo_action_document_not_found') return messages.document;
  if (errorCode === 'gandeo_action_document_ambiguous') return messages.documentAmbiguous;
  for (const kind of ['unit', 'pasture', 'sector', 'feed_plan'] as const) {
    if (errorCode === `gandeo_action_${kind}_not_found`) {
      if (kind === 'unit') return messages.unit;
      if (kind === 'pasture') return messages.pasture;
      if (kind === 'sector') return messages.sector;
      return messages.feedPlan;
    }
    if (errorCode === `gandeo_action_${kind}_ambiguous`) {
      if (kind === 'unit') return messages.unitAmbiguous;
      if (kind === 'pasture') return messages.pastureAmbiguous;
      if (kind === 'sector') return messages.sectorAmbiguous;
      return messages.feedPlanAmbiguous;
    }
  }
  return messages.invalid;
}

export async function POST(req: Request) {
  let responseLocale: 'es' | 'gl' = 'es';

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json()) as ChatRequestBody;
    const { messages, farmId, locale } = body;
    const userLocale = typeof locale === 'string' && (locale === 'es' || locale === 'gl') ? locale : 'es';
    responseLocale = userLocale;
    const earlyResponseCopy = getGandeoBotEarlyResponseCopy(userLocale);

    if (!Array.isArray(messages) || !messages.every(isIncomingChatMessage)) {
      return NextResponse.json({ error: 'Invalid messages' }, { status: 400 });
    }

    const conversationCharacters = messages.reduce(
      (total, message) => total + message.content.length,
      0,
    );

    if (
      messages.length > maxChatMessages ||
      messages.some((message) => message.content.length > maxChatMessageCharacters) ||
      conversationCharacters > maxChatConversationCharacters
    ) {
      return NextResponse.json({ error: 'chat_input_too_large' }, { status: 413 });
    }

    if (typeof farmId !== 'string' || !farmId) {
      return NextResponse.json({ error: 'Missing farmId' }, { status: 400 });
    }

    const farms = await getCurrentUserFarms();
    const farm = farms.find(f => f.id === farmId);

    if (!farm) {
      return NextResponse.json({ error: 'Farm not found or unauthorized' }, { status: 403 });
    }
    const allowDraftActions = getFarmCapabilities(farm.role).canEditFarmData;

    const lastUserMessage = [...messages].reverse().find((message) => message.role === 'user');

    await enforceRateLimit({
      action: 'ai.chat',
      identifiers: [user.id, getClientIp(req.headers)],
    });

    if (process.env.GANDEO_DESKTOP_TOKEN && req.headers.get('origin') !== 'http://127.0.0.1:3267') {
      return NextResponse.json({error:'Invalid origin'}, {status:403});
    }
    if (process.env.GANDEO_LOCAL !== '1' && !process.env.GANDEO_DESKTOP_TOKEN && body.personal !== undefined) {
      return NextResponse.json({ error: 'Personal provider is only available in Gandeo Local' }, { status: 400 });
    }
    const personal = process.env.GANDEO_DESKTOP_TOKEN
      ? await desktopProfile(farm.id, body.revision)
      : (process.env.GANDEO_LOCAL === '1' ? parsePersonalChat(body.personal) : null);
    if (process.env.GANDEO_DESKTOP_TOKEN && !personal) {
      return NextResponse.json({content: userLocale === 'gl'
        ? 'Revisa a conexión de Gandiño en Configuración - Preferencias.'
        : 'Revisa la conexión de Gandiño en Configuración - Preferencias.'}, {status:409});
    }
    if (process.env.GANDEO_LOCAL === '1' && (!personal || req.headers.get('origin') !== (process.env.GANDEO_DESKTOP_TOKEN ? 'http://127.0.0.1:3267' : 'http://127.0.0.1:3167'))) {
      return NextResponse.json({error:'Local provider and consent required'}, {status:400});
    }
    if (!personal) return NextResponse.json({ error: 'Invalid connection' }, { status: 400 });

    const productionSettings = await getFarmProductionSettings(farm.id, farm.farmType);
    const navigationPrompt = buildGandeoBotNavigationPrompt(userLocale, farm.id, {
      farmType: farm.farmType,
      dairyProcessingEnabled: productionSettings.dairyProcessingEnabled,
    });
    const queryContext = messages.slice(-4).map((message) => message.content).join('\n');
    const farmContext = await buildGandeoBotFarmContext(farm.id, farm.name, undefined, queryContext);

    // Build the system prompt
    const systemPrompt = buildGandeoBotSystemPrompt({
      locale: userLocale,
      farmContext,
      navigationPrompt,
      contextDate: getTodayInMadrid(),
      allowDraftActions,
    });

    if (personal) {
      const { error } = await createAdminClient().from('audit_events').insert({
        farm_id: farm.id, actor_user_id: user.id, actor_type: 'user',
        entity_type: 'farm', entity_id: farm.id, action: 'gandino.personal_chat.requested',
        metadata: { provider: personal.provider },
      });
      if (error) return NextResponse.json({ content: earlyResponseCopy.serviceUnavailable }, { status: 503 });
    }
    const responseText = await personalChat(personal, systemPrompt, messages.map(({ role, content }) => ({ role, content })), req.signal);
    if (!responseText) {
      if (personal && 'address' in personal) return NextResponse.json({content: userLocale === 'gl'
        ? 'Comproba o servidor e o modelo en Preferencias.' : 'Comprueba el servidor y el modelo en Preferencias.'}, {status:502});
      if (personal && personal.provider === 'ollama') return NextResponse.json({content: userLocale === 'gl'
        ? 'Comproba que Ollama está aberto e o modelo responde.' : 'Comprueba que Ollama está abierto y el modelo responde.'}, {status:502});
      if (personal && personal.provider === 'codex') return NextResponse.json({content: userLocale === 'gl'
        ? 'Comproba a sesión de Codex CLI con codex login.' : 'Comprueba la sesión de Codex CLI con codex login.'}, { status: 502 });
      return NextResponse.json({ content: userLocale === 'gl'
        ? 'Sen resposta completa. Revisa a clave e o saldo do provedor.'
        : 'Sin respuesta completa. Revisa la clave y el saldo del proveedor.' }, { status: 502 });
    }

    const rawResponse = filterThinkingTags(responseText);
    const extractedVisuals = extractGandeoBotVisuals(rawResponse);
    const extractedDraft = allowDraftActions
      ? extractGandeoBotActionDraft(extractedVisuals.content)
      : { content: extractedVisuals.content, rawDraft: null, invalid: false };
    let actionDrafts;
    let responseContent = extractedDraft.content;

    if (extractedDraft.invalid) {
      responseContent = getActionDraftFallback(userLocale);
    } else if (extractedDraft.rawDraft !== null) {
      try {
        actionDrafts = await prepareGandeoDraftBatch(farm.id, extractedDraft.rawDraft);
      } catch (error) {
        responseContent = getActionDraftFallback(userLocale, getErrorMessage(error));
      }
    }

    const formattedResponse = formatProfessionalBotResponse(responseContent);
    const parsedResponse = parseSupportEscalation(formattedResponse);
    const supportRequired = parsedResponse.required || Boolean(
      lastUserMessage && explicitSupportRequestPattern.test(lastUserMessage.content),
    );

    return NextResponse.json({
      role: 'assistant',
      content: parsedResponse.content,
      visuals: extractedVisuals.visuals.length > 0 ? extractedVisuals.visuals : undefined,
      supportRequired,
      supportReason: supportRequired ? lastUserMessage?.content.slice(0, 500) : undefined,
      actionDraft: actionDrafts?.[0],
      actionDrafts,
    });

  } catch (error: unknown) {
    console.error('Chat API Error:', error);
    if (getErrorMessage(error) === 'opencode_go_truncated_response') {
      return NextResponse.json(
        { content: getGandeoBotEarlyResponseCopy(responseLocale).responseTooLong },
        { status: 422 },
      );
    }

    if (getErrorMessage(error) === 'rate_limited') {
      return NextResponse.json(
        { content: getGandeoBotEarlyResponseCopy(responseLocale).dailyLimit },
        { status: 429 },
      );
    }

    if (getErrorMessage(error) === 'rate_limit_unavailable') {
      return NextResponse.json(
        { content: getGandeoBotEarlyResponseCopy(responseLocale).serviceUnavailable },
        { status: 503 },
      );
    }

    return NextResponse.json(
      { content: getGandeoBotEarlyResponseCopy(responseLocale).serviceUnavailable },
      { status: 503 },
    );
  }
}
