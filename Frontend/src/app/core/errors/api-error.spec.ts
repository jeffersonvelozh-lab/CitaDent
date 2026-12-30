import { HttpErrorResponse } from '@angular/common/http';

import { errorCodeOf, toErrorMessage } from './api-error';
import {
  DUPLICATE_MESSAGES,
  ERROR_CODES,
  ERROR_MESSAGES,
  NOT_FOUND_MESSAGES,
  STATUS_MESSAGES,
} from './error-messages';

/** An API error as Angular delivers it: the ProblemDetails body is already parsed. */
const problem = (status: number, code?: string, detail = 'English detail from the API.') =>
  new HttpErrorResponse({
    status,
    statusText: 'Error',
    url: '/api/test',
    error: { title: 'Error', status, detail, ...(code === undefined ? {} : { code }) },
  });

describe('error messages', () => {
  // Codes the backend can answer today (ErrorStatusCodes.cs and the codes it throws). If the
  // backend adds one, add it here and to ERROR_CODES.
  const backendCodes = [
    'VALIDATION',
    'AUTH-INVALID-CREDENTIALS',
    'TOO-MANY-ATTEMPTS',
    'NOT-FOUND',
    'DUPLICATE',
    'LAST-ADMIN',
    'INTERNAL',
    ...[1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19].map(
      (n) => `RN-${String(n).padStart(2, '0')}`,
    ),
  ];

  it('has a message for every backend code', () => {
    expect([...ERROR_CODES].sort()).toEqual([...backendCodes].sort());
    for (const code of ERROR_CODES) {
      expect(ERROR_MESSAGES[code].trim(), code).not.toBe('');
    }
  });

  it('does not repeat a message for two different rules', () => {
    const ruleMessages = ERROR_CODES.filter((code) => code.startsWith('RN-')).map(
      (code) => ERROR_MESSAGES[code],
    );

    expect(new Set(ruleMessages).size).toBe(ruleMessages.length);
  });

  it.each(ERROR_CODES.map((code) => [code]))('translates %s', (code) => {
    const status = code === 'VALIDATION' ? 400 : 422;

    expect(toErrorMessage(problem(status, code))).toBe(ERROR_MESSAGES[code]);
  });

  it.each([
    ['RN-02', 409, 'El odontólogo ya tiene una cita en ese horario.'],
    ['RN-03', 409, 'No hay sillón libre: el sillón elegido ya está ocupado en ese horario.'],
    ['RN-06', 422, 'No se puede agendar una cita en el pasado.'],
    ['RN-09', 403, 'Solo el odontólogo asignado o un administrador puede completar esta cita.'],
    ['LAST-ADMIN', 409, 'Debe quedar al menos un administrador activo.'],
  ])('gives the code priority over the HTTP status (%s)', (code, status, message) => {
    expect(toErrorMessage(problem(status, code))).toBe(message);
  });

  it('never shows the English detail of the API', () => {
    const message = toErrorMessage(
      problem(409, 'RN-02', 'The dentist already has an appointment.'),
    );

    expect(message).not.toContain('dentist');
  });

  describe('per entity', () => {
    it.each(Object.entries(DUPLICATE_MESSAGES))('explains DUPLICATE for %s', (entity, message) => {
      expect(toErrorMessage(problem(409, 'DUPLICATE'), entity as never)).toBe(message);
    });

    it.each(Object.entries(NOT_FOUND_MESSAGES))('explains NOT-FOUND for %s', (entity, message) => {
      expect(toErrorMessage(problem(404, 'NOT-FOUND'), entity as never)).toBe(message);
    });

    it('falls back to the general DUPLICATE message for an entity without one', () => {
      expect(toErrorMessage(problem(409, 'DUPLICATE'), 'appointment')).toBe(
        ERROR_MESSAGES.DUPLICATE,
      );
    });

    it('ignores the entity for other codes', () => {
      expect(toErrorMessage(problem(409, 'RN-02'), 'patient')).toBe(ERROR_MESSAGES['RN-02']);
    });
  });

  describe('without a code', () => {
    it.each([
      [0, STATUS_MESSAGES.network],
      [401, STATUS_MESSAGES.unauthorized],
      [403, STATUS_MESSAGES.forbidden],
      [404, STATUS_MESSAGES.notFound],
      [429, STATUS_MESSAGES.tooManyRequests],
      [500, STATUS_MESSAGES.server],
      [503, STATUS_MESSAGES.server],
      [418, STATUS_MESSAGES.unknown],
    ])('uses the HTTP status %s', (status, message) => {
      const error = new HttpErrorResponse({ status, statusText: 'Error', url: '/api/test' });

      expect(toErrorMessage(error)).toBe(message);
    });

    it('uses the status when the body is not ProblemDetails', () => {
      const error = new HttpErrorResponse({ status: 502, error: '<html>Bad Gateway</html>' });

      expect(errorCodeOf(error)).toBeNull();
      expect(toErrorMessage(error)).toBe(STATUS_MESSAGES.server);
    });
  });

  it('warns about an unknown code and falls back to the status', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      expect(toErrorMessage(problem(422, 'RN-99'))).toBe(STATUS_MESSAGES.unknown);
      expect(toErrorMessage(problem(500, 'NEW-CODE'))).toBe(STATUS_MESSAGES.server);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('RN-99'));
    } finally {
      warn.mockRestore();
    }
  });

  it('gives a general message for errors that are not HTTP errors', () => {
    expect(toErrorMessage(new Error('boom'))).toBe(STATUS_MESSAGES.unknown);
    expect(toErrorMessage(undefined)).toBe(STATUS_MESSAGES.unknown);
  });

  it.each([
    [{ code: 'RN-02' }, 'RN-02'],
    [{ code: '' }, null],
    [{ code: 42 }, null],
    [null, null],
  ])('reads the code from the body %j', (body, code) => {
    expect(errorCodeOf(new HttpErrorResponse({ status: 409, error: body }))).toBe(code);
  });
});
