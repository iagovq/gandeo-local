import es from '@/messages/es.json';
import gl from '@/messages/gl.json';
import { defaultLocale, type Locale } from '@/lib/i18n/config';

const messages = {
  es,
  gl,
};

export type Messages = (typeof messages)[typeof defaultLocale];

export function getMessages(locale: Locale): Messages {
  return messages[locale];
}
