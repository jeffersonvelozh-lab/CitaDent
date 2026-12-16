import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { map, Observable, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { LoginRequest, LoginResponse, Role, ROLES, Session } from './auth.models';

export const SESSION_STORAGE_KEY = 'citadent.session';

/**
 * Keeps the signed-in session. It lives in `sessionStorage`, so it ends when the tab or the
 * browser is closed (reception computers are shared).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly sessionState = signal<Session | null>(restoreSession());

  readonly session = this.sessionState.asReadonly();

  login(request: LoginRequest): Observable<Session> {
    return this.http.post<LoginResponse>(`${environment.apiUrl}/auth/login`, request).pipe(
      map((response) => toSession(response, request.email)),
      tap((session) => {
        writeStorage(session);
        this.sessionState.set(session);
      }),
    );
  }

  logout(): void {
    removeStorage();
    this.sessionState.set(null);
  }

  /** True when there is a session that has not expired. An expired session is discarded. */
  isAuthenticated(): boolean {
    const session = this.sessionState();
    if (session === null) {
      return false;
    }
    if (isExpired(session)) {
      this.logout();
      return false;
    }
    return true;
  }

  hasRole(...roles: readonly Role[]): boolean {
    return this.isAuthenticated() && roles.includes(this.sessionState()!.role);
  }
}

function toSession(response: LoginResponse, fallbackEmail: string): Session {
  const claims = readTokenClaims(response.accessToken);
  return {
    accessToken: response.accessToken,
    expiresAt: response.expiresAt,
    role: response.role,
    userId: typeof claims['sub'] === 'string' ? claims['sub'] : '',
    name: typeof claims['name'] === 'string' ? claims['name'] : '',
    email: typeof claims['email'] === 'string' ? claims['email'] : fallbackEmail,
  };
}

/** Reads the JWT payload without validating it: the API validates the token on every call. */
function readTokenClaims(token: string): Record<string, unknown> {
  try {
    const payload = token.split('.')[1];
    if (!payload) {
      return {};
    }
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
    const claims: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof claims === 'object' && claims !== null ? (claims as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function isExpired(session: Session): boolean {
  const expiresAt = Date.parse(session.expiresAt);
  return Number.isNaN(expiresAt) || expiresAt <= Date.now();
}

function restoreSession(): Session | null {
  const session = parseSession(readStorage());
  if (session === null || isExpired(session)) {
    removeStorage();
    return null;
  }
  return session;
}

function parseSession(json: string | null): Session | null {
  if (json === null) {
    return null;
  }
  try {
    const value: unknown = JSON.parse(json);
    if (typeof value !== 'object' || value === null) {
      return null;
    }
    const candidate = value as Record<string, unknown>;
    const { accessToken, userId, expiresAt, role, name, email } = candidate;
    // A session stored before `userId` existed is discarded: signing in again fills it.
    if (
      typeof accessToken === 'string' &&
      typeof userId === 'string' &&
      typeof expiresAt === 'string' &&
      typeof role === 'string' &&
      (ROLES as readonly string[]).includes(role) &&
      typeof name === 'string' &&
      typeof email === 'string'
    ) {
      return { accessToken, userId, expiresAt, role: role as Role, name, email };
    }
    return null;
  } catch {
    return null;
  }
}

// The browser can refuse storage (for example, with strict privacy settings): the session then
// only lasts until the page is reloaded.
function readStorage(): string | null {
  try {
    return sessionStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStorage(session: Session): void {
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // See readStorage.
  }
}

function removeStorage(): void {
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // See readStorage.
  }
}
