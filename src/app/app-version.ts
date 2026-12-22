// Valori inseriti da scripts/build.mjs; mancano nel server di sviluppo e nei test.
declare const APP_VERSION_LABEL: string | undefined;
declare const APP_VERSION_DATE: string | undefined;

export const APP_VERSION = typeof APP_VERSION_LABEL === 'string' ? APP_VERSION_LABEL : 'sviluppo';
export const APP_VERSION_TITLE = typeof APP_VERSION_DATE === 'string'
  ? `Versione ${APP_VERSION} del ${APP_VERSION_DATE}`
  : 'Versione di sviluppo';
