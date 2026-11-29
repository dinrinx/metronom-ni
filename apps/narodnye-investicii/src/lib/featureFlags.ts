// Фича-флаги (SPEC 2.7). Сбор «Пересматриваю стратегию» скрыт: FEATURE_RECOVERY_CAMPAIGN=false по умолчанию.
// Значение подставляется при сборке через `env` в next.config.ts.
export const FEATURE_RECOVERY_CAMPAIGN = process.env.FEATURE_RECOVERY_CAMPAIGN === "true";
