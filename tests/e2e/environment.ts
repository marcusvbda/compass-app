/** What the server under test and the tests both need to know. */
export const port = '8790';
export const baseURL = `http://localhost:${port}`;
const reverbPort = '8791';
export const databaseURL =
    process.env.E2E_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:5432/trakt_e2e?sslmode=disable';
export const logFile = 'storage/framework/e2e.log';

// Seeded on every run into a database that is emptied first.
export const owner = { name: 'Olivia Owner', email: 'owner@e2e.test', password: 'owner password e2e' };
export const operator = { name: 'Otto Operator', email: 'operator@e2e.test', password: 'operator password e2e' };
export const unverified = { name: 'Ursula', email: 'unverified@e2e.test', password: 'unverified password e2e' };

export const serverEnv = {
    E2E_DATABASE_URL: databaseURL,
    E2E_LOG: logFile,
    E2E_PORT: port,
    APP_NAME: 'trakt',
    // Local keeps the link of the logged email, which the journeys follow.
    APP_ENV: 'local',
    APP_DEBUG: 'false',
    // The journeys sign up.
    REGISTRATION_ENABLED: 'true',
    APP_URL: baseURL,
    APP_LOCALE: 'pt_BR',
    APP_FALLBACK_LOCALE: 'pt_BR',
    LOG_CHANNEL: 'stderr',
    LOG_LEVEL: 'info',
    SESSION_DRIVER: 'database',
    SESSION_COOKIE: 'app_session',
    SESSION_SECURE_COOKIE: 'false',
    CACHE_STORE: 'database',
    QUEUE_CONNECTION: 'database',
    BROADCAST_CONNECTION: 'reverb',
    // A WebSocket server of its own, so that a running "npm run dev" is not in the way.
    REVERB_APP_ID: 'e2e',
    REVERB_APP_KEY: 'e2e-key',
    REVERB_APP_SECRET: 'e2e-secret',
    REVERB_HOST: 'localhost',
    REVERB_PORT: reverbPort,
    REVERB_SCHEME: 'http',
    REVERB_SERVER_PORT: reverbPort,
    VITE_REVERB_APP_KEY: 'e2e-key',
    VITE_REVERB_HOST: 'localhost',
    VITE_REVERB_PORT: reverbPort,
    VITE_REVERB_SCHEME: 'http',
    // Answers by script: no journey reaches a provider.
    AI_PROVIDER: 'script',
    AI_TRANSCRIPTION_PROVIDER: 'script',
    INERTIA_SSR: 'false',
    MAIL_MAILER: 'log',
    MAIL_FROM_ADDRESS: 'hello@e2e.test',
    MAIL_ALLOW_REAL_DELIVERY: 'false',
    RESEND_API_KEY: '',
    SEED_OWNER_NAME: owner.name,
    SEED_OWNER_EMAIL: owner.email,
    SEED_OWNER_PASSWORD: owner.password,
    SEED_OPERATOR_NAME: operator.name,
    SEED_OPERATOR_EMAIL: operator.email,
    SEED_OPERATOR_PASSWORD: operator.password,
    SEED_UNVERIFIED_NAME: unverified.name,
    SEED_UNVERIFIED_EMAIL: unverified.email,
    SEED_UNVERIFIED_PASSWORD: unverified.password,
};
