import type { Locale } from '@/lib/i18n/config';

const earlyResponseCopy = {
  es: {
    supportReport:
      'Vale, se lo voy a pasar al equipo técnico de Gandeo para que lo revisen. Gracias por avisar. Si puedes, dime también qué estabas intentando hacer, en qué pantalla estabas y qué mensaje de error te apareció.',
    dailyLimit:
      'Has superado el límite de consultas diarias a GandeoBot. Puedes revisar tus límites en la configuración de tu perfil o mejorar tu plan para obtener más consultas.',
    serviceUnavailable:
      'Servicio no disponible ahora mismo. Vuelve a intentarlo más tarde.',
    responseTooLong:
      'La respuesta ha quedado demasiado larga para enviarla completa. Prueba a dividir la consulta en una parte más concreta y Gandiño te responderá sin perder claridad.',
  },
  gl: {
    supportReport:
      'De acordo. Vou pasarllo ao equipo técnico de Gandeo para que o revise. Grazas por avisar. Se podes, dime tamén que estabas intentando facer, en que pantalla estabas e que mensaxe de erro apareceu.',
    dailyLimit:
      'Superaches o límite de consultas diarias a GandeoBot. Podes revisar os teus límites na configuración do perfil ou mellorar o teu plan para obter máis consultas.',
    serviceUnavailable:
      'O servizo non está dispoñible agora mesmo. Téntao de novo máis tarde.',
    responseTooLong:
      'A resposta quedou longa de máis para enviala completa. Proba a dividir a consulta nunha parte máis concreta e Gandiño responderache sen perder claridade.',
  },
} as const satisfies Record<Locale, { supportReport: string; dailyLimit: string; serviceUnavailable: string; responseTooLong: string }>;

export function getGandeoBotEarlyResponseCopy(locale: Locale) {
  return earlyResponseCopy[locale];
}
