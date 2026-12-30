/**
 * The one dictionary of error messages shown to users. The API answers errors as ProblemDetails
 * with a `code` (see `Backend/WebApiRest/Errors/ErrorStatusCodes.cs`): every code listed there
 * must be in ERROR_CODES, and TypeScript makes sure each one has its message.
 */

export const ERROR_CODES = [
  'VALIDATION',
  'AUTH-INVALID-CREDENTIALS',
  'TOO-MANY-ATTEMPTS',
  'NOT-FOUND',
  'DUPLICATE',
  'LAST-ADMIN',
  'INTERNAL',
  'RN-01',
  'RN-02',
  'RN-03',
  'RN-05',
  'RN-06',
  'RN-07',
  'RN-08',
  'RN-09',
  'RN-10',
  'RN-11',
  'RN-12',
  'RN-13',
  'RN-14',
  'RN-15',
  'RN-16',
  'RN-17',
  'RN-18',
  'RN-19',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

// RN-04 is not here: two back-to-back appointments are allowed, so it never fails.
// Some codes have more than one cause (RN-05, RN-10, RN-16): the message covers all of them.
export const ERROR_MESSAGES: Readonly<Record<ErrorCode, string>> = {
  VALIDATION: 'Algunos datos no son válidos. Revisa el formulario.',
  'AUTH-INVALID-CREDENTIALS': 'Correo o contraseña incorrectos.',
  'TOO-MANY-ATTEMPTS':
    'Demasiados intentos de inicio de sesión. Espera un minuto e intenta de nuevo.',
  'NOT-FOUND': 'El registro no existe o ya no está disponible.',
  DUPLICATE: 'Ya existe un registro con esos datos.',
  'LAST-ADMIN': 'Debe quedar al menos un administrador activo.',
  INTERNAL: 'Ocurrió un error en el servidor. Intenta de nuevo.',
  'RN-01': 'El horario no es válido: el fin debe ser posterior al inicio.',
  'RN-02': 'El odontólogo ya tiene una cita en ese horario.',
  'RN-03': 'No hay sillón libre: el sillón elegido ya está ocupado en ese horario.',
  'RN-05': 'El horario está fuera de la jornada del odontólogo o cae en un período bloqueado.',
  'RN-06': 'No se puede agendar una cita en el pasado.',
  'RN-07': 'Solo se puede cambiar el estado de una cita agendada.',
  'RN-08': 'Indica el motivo de la cancelación.',
  'RN-09': 'Solo el odontólogo asignado o un administrador puede completar esta cita.',
  'RN-10': 'La cédula o el pasaporte no es válido.',
  'RN-11': 'El paciente tiene citas y no se puede eliminar; desactívalo.',
  'RN-12': 'Un paciente menor de edad necesita un representante con nombre y teléfono.',
  'RN-13': 'El diente o la cara indicados no son válidos en la numeración FDI.',
  'RN-14':
    'Los cambios anteriores del odontograma no se pueden modificar; registra un cambio nuevo.',
  'RN-15': 'Solo el odontólogo o un administrador puede ver las notas clínicas.',
  'RN-16': 'La duración debe ser mayor a cero y el precio no puede ser negativo.',
  'RN-17': 'El estado o el precio del ítem del plan de tratamiento no es válido.',
  'RN-18': 'El abono no puede superar el saldo pendiente.',
  'RN-19': 'Solo un administrador puede anular un abono, indicando el motivo.',
};

/** What a screen was working with, to say what is duplicated or missing. */
export type ErrorEntity =
  'patient' | 'procedure' | 'chair' | 'dentist' | 'user' | 'appointment' | 'scheduleBlock';

// The API answers DUPLICATE only for these entities. For a dentist it can be the email of their
// user or the license number: the API does not say which.
export const DUPLICATE_MESSAGES: Readonly<Partial<Record<ErrorEntity, string>>> = {
  patient: 'Ya existe un paciente con ese documento.',
  procedure: 'Ya existe un procedimiento con ese nombre.',
  chair: 'Ya existe un sillón con ese nombre.',
  dentist: 'Ya existe un usuario con ese correo o un odontólogo con esa licencia.',
  user: 'Ya existe un usuario con ese correo.',
};

export const NOT_FOUND_MESSAGES: Readonly<Record<ErrorEntity, string>> = {
  patient: 'El paciente no existe o ya no está disponible.',
  procedure: 'El procedimiento no existe o ya no está disponible.',
  chair: 'El sillón no existe o ya no está disponible.',
  dentist: 'El odontólogo no existe o ya no está disponible.',
  user: 'El usuario no existe o ya no está disponible.',
  appointment: 'La cita no existe o ya no está disponible.',
  scheduleBlock: 'El bloqueo de agenda no existe o ya no está disponible.',
};

/** For answers without a code: network failures and the 401/403 of the API's authorization. */
export const STATUS_MESSAGES = {
  network: 'No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.',
  unauthorized: 'Tu sesión expiró. Inicia sesión de nuevo.',
  forbidden: 'No tienes permiso para realizar esta acción.',
  notFound: 'No se encontró lo que buscabas.',
  tooManyRequests: 'Demasiadas solicitudes. Espera un minuto e intenta de nuevo.',
  server: 'Ocurrió un error en el servidor. Intenta de nuevo.',
  unknown: 'No se pudo completar la operación. Intenta de nuevo.',
} as const;
