/** What the server under test and the tests both need to know. */
export const port = '8790';
export const baseURL = `http://localhost:${port}`;
export const databaseURL =
    process.env.E2E_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:5432/compass_e2e?sslmode=disable';
export const logFile = 'storage/framework/e2e.log';

// Seeded on every run into a database that is emptied first.
export const owner = { name: 'Olivia Owner', email: 'owner@e2e.test', password: 'owner password e2e' };
export const operator = { name: 'Otto Operator', email: 'operator@e2e.test', password: 'operator password e2e' };
export const unverified = { name: 'Ursula', email: 'unverified@e2e.test', password: 'unverified password e2e' };

export const serverEnv = {
    E2E_DATABASE_URL: databaseURL,
    E2E_LOG: logFile,
    E2E_PORT: port,
    APP_NAME: 'compasso',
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
    BROADCAST_CONNECTION: 'log',
    INERTIA_SSR: 'false',
    MAIL_MAILER: 'log',
    MAIL_FROM_ADDRESS: 'hello@e2e.test',
    MAIL_ALLOW_REAL_DELIVERY: 'false',
    RESEND_API_KEY: '',
    SEED_WORKSPACE_NAME: 'End to end',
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
