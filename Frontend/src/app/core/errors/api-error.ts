import { HttpErrorResponse } from '@angular/common/http';

import {
  DUPLICATE_MESSAGES,
  ERROR_CODES,
  ERROR_MESSAGES,
  ErrorCode,
  ErrorEntity,
  NOT_FOUND_MESSAGES,
  STATUS_MESSAGES,
} from './error-messages';

/** The `code` of an API error (a ProblemDetails body), or null when it has none. */
export function errorCodeOf(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  if (typeof body === 'object' && body !== null && 'code' in body) {
    const code = (body as { code: unknown }).code;
    return typeof code === 'string' && code.length > 0 ? code : null;
  }
  return null;
}

/**
 * The Spanish message for a failed call. `entity` says what the screen was saving or reading,
 * to explain DUPLICATE and NOT-FOUND. The API's own `detail` (in English) is never shown.
 */
export function toErrorMessage(error: unknown, entity?: ErrorEntity): string {
  if (!(error instanceof HttpErrorResponse)) {
    return STATUS_MESSAGES.unknown;
  }

  const code = errorCodeOf(error);
  if (code !== null) {
    if (isErrorCode(code)) {
      return messageForCode(code, entity);
    }
    console.warn(`Código de error sin mensaje en el diccionario: ${code}`);
  }

  return messageForStatus(error.status);
}

function isErrorCode(code: string): code is ErrorCode {
  return (ERROR_CODES as readonly string[]).includes(code);
}

function messageForCode(code: ErrorCode, entity: ErrorEntity | undefined): string {
  if (entity !== undefined) {
    if (code === 'DUPLICATE') {
      return DUPLICATE_MESSAGES[entity] ?? ERROR_MESSAGES[code];
    }
    if (code === 'NOT-FOUND') {
      return NOT_FOUND_MESSAGES[entity];
    }
  }
  return ERROR_MESSAGES[code];
}

function messageForStatus(status: number): string {
  if (status === 0) {
    return STATUS_MESSAGES.network;
  }
  if (status === 401) {
    return STATUS_MESSAGES.unauthorized;
  }
  if (status === 403) {
    return STATUS_MESSAGES.forbidden;
  }
  if (status === 404) {
    return STATUS_MESSAGES.notFound;
  }
  if (status === 429) {
    return STATUS_MESSAGES.tooManyRequests;
  }
  if (status >= 500) {
    return STATUS_MESSAGES.server;
  }
  return STATUS_MESSAGES.unknown;
}
