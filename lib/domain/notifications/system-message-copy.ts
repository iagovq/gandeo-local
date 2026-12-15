import type { Locale } from '@/lib/i18n/config';

export const systemMessageKeys = [
  'alert.treatment.scheduled',
  'alert.treatment.withdrawal_ending',
  'alert.birth.expected',
  'alert.birth.imminent',
  'alert.heat.expected',
  'alert.weight.stale',
  'alert.document.pending_review',
  'notification.document.received_email',
  'notification.subsidy.high_priority',
] as const;

export type SystemMessageKey = (typeof systemMessageKeys)[number];
export type SystemMessageParams = Record<string, unknown>;

type SystemMessageCopy = {
  title: string;
  body: string | null;
};

type StoredSystemMessage = SystemMessageCopy & {
  messageKey: string | null | undefined;
  messageParams: SystemMessageParams;
};

const alertTitles: Record<Exclude<SystemMessageKey, 'notification.subsidy.high_priority' | 'notification.document.received_email'>, Record<Locale, string>> = {
  'alert.treatment.scheduled': {
    es: 'Tratamiento programado próximo',
    gl: 'Tratamento programado próximo',
  },
  'alert.treatment.withdrawal_ending': {
    es: 'Retirada próxima a vencer',
    gl: 'Retirada próxima a vencer',
  },
  'alert.birth.expected': {
    es: 'Parto previsto próximamente',
    gl: 'Parto previsto proximamente',
  },
  'alert.birth.imminent': {
    es: 'Parto inminente',
    gl: 'Parto inminente',
  },
  'alert.heat.expected': {
    es: 'Posible celo próximo',
    gl: 'Posible celo próximo',
  },
  'alert.weight.stale': {
    es: 'Animal sin pesada reciente',
    gl: 'Animal sen pesada recente',
  },
  'alert.document.pending_review': {
    es: 'Documento pendiente de revisar',
    gl: 'Documento pendente de revisar',
  },
};

function getPlainParam(params: SystemMessageParams, key: string, fallback: string) {
  const value = params[key];
  return value === null || value === undefined || value === '' ? fallback : String(value);
}

function getDocumentCount(params: SystemMessageParams) {
  const parsed = Number.parseInt(getPlainParam(params, 'documentCount', '1'), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export function isSystemMessageKey(value: unknown): value is SystemMessageKey {
  return typeof value === 'string' && systemMessageKeys.some((key) => key === value);
}

export function resolveSystemMessage(
  key: string | null | undefined,
  params: SystemMessageParams,
  locale: Locale,
): SystemMessageCopy | null {
  if (!isSystemMessageKey(key)) {
    return null;
  }

  if (key === 'notification.document.received_email') {
    const senderName = getPlainParam(params, 'senderName', locale === 'gl' ? 'Remitente' : 'Remitente')
      .slice(0, 120);
    const senderEmail = getPlainParam(params, 'senderEmail', '').slice(0, 180);
    const subject = getPlainParam(params, 'subject', locale === 'gl' ? 'Sen asunto' : 'Sin asunto')
      .slice(0, 180);
    const documentTitle = getPlainParam(
      params,
      'documentTitle',
      locale === 'gl' ? 'Documento recibido' : 'Documento recibido',
    ).slice(0, 180);
    const documentCount = getDocumentCount(params);
    const senderLabel = senderEmail ? `${senderName} <${senderEmail}>` : senderName;
    const documentLabel = locale === 'gl'
      ? `${documentCount} documento${documentCount === 1 ? '' : 's'}`
      : `${documentCount} documento${documentCount === 1 ? '' : 's'}`;

    if (locale === 'gl') {
      return {
        title: 'Novo documento recibido por email',
        body: `De: ${senderLabel}. Asunto: ${subject}. ${documentLabel}: ${documentTitle}. Revisa e valida o borrador.`,
      };
    }

    return {
      title: 'Nuevo documento recibido por email',
      body: `De: ${senderLabel}. Asunto: ${subject}. ${documentLabel}: ${documentTitle}. Revisa y valida el borrador.`,
    };
  }

  if (key !== 'notification.subsidy.high_priority') {
    return {
      title: alertTitles[key][locale],
      body: null,
    };
  }

  const sourceName = getPlainParam(params, 'sourceName', locale === 'gl' ? 'Oficial' : 'Oficial');
  const opportunityTitle = getPlainParam(
    params,
    'opportunityTitle',
    locale === 'gl' ? 'Nova axuda ou noticia relevante' : 'Nueva ayuda o noticia relevante',
  ).slice(0, 150);

  if (locale === 'gl') {
    return {
      title: 'Nova axuda relevante detectada',
      body: `Fonte: ${sourceName}. ${opportunityTitle}... Revisa o Radar de axudas para confirmar se encaixa.`,
    };
  }

  return {
    title: 'Nueva ayuda relevante detectada',
    body: `Fuente: ${sourceName}. ${opportunityTitle}... Revisa el Radar de ayudas para confirmar si encaja.`,
  };
}

export function createSystemMessageFallback(
  messageKey: SystemMessageKey,
  messageParams: SystemMessageParams = {},
) {
  const copy = resolveSystemMessage(messageKey, messageParams, 'es');

  if (!copy) {
    throw new Error('invalid_system_message_key');
  }

  return {
    messageKey,
    messageParams,
    ...copy,
  };
}

export function localizeStoredSystemMessage(
  stored: StoredSystemMessage,
  locale: Locale,
): SystemMessageCopy {
  const localized = resolveSystemMessage(stored.messageKey, stored.messageParams, locale);

  return {
    title: localized?.title ?? stored.title,
    body: localized?.body ?? stored.body,
  };
}
