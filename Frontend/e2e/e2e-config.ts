/**
 * Values for the end-to-end run. They only work against the throwaway `citadent_e2e` database,
 * which is dropped and created again on every run, so none of them is a real secret.
 */
export const E2E = {
  apiPort: 5081,
  webPort: 4201,
  database: 'citadent_e2e',
  /** The password of the demo accounts (`Seed:Demo:Password`). */
  demoPassword: 'e2e-demo-password',
  reception: { email: 'recepcion.demo@citadent.test', name: 'Recepción Demo' },
  admin: {
    email: 'admin.e2e@citadent.test',
    fullName: 'Administración E2E',
    password: 'e2e-admin-password',
  },
} as const;

/** The development PostgreSQL of `docker-compose.yml`, on the e2e database. */
export const E2E_CONNECTION_STRING = `Host=localhost;Port=5433;Database=${E2E.database};Username=citadent;Password=citadent_dev`;
