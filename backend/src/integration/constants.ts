export const INTEGRATION_DB_PORT = 54329;
export const INTEGRATION_DB_URL = `postgresql://postgres:postgres@127.0.0.1:${INTEGRATION_DB_PORT}/postgres`;
export const JWKS_PORT = 54400;
export const SUPABASE_URL = `http://127.0.0.1:${JWKS_PORT}`;
export const WEBHOOK_SECRET = "local-integration-webhook-secret";
