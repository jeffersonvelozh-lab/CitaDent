// En desarrollo, `ng serve` envía /api a la API local mediante proxy.conf.json.
export const environment = {
  apiUrl: '/api',
  /** Debe coincidir con `Clinic:TimeZone` del backend. */
  clinicTimeZone: 'America/Guayaquil',
};
