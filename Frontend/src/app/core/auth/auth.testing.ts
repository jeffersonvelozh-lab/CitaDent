// Helpers for unit tests only.
import { Role, Session } from './auth.models';
import { SESSION_STORAGE_KEY } from './auth.service';

/** Builds an unsigned JWT with the given claims (the app only reads the payload). */
export function fakeToken(claims: Record<string, unknown>): string {
  const encode = (value: unknown) => {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}.signature`;
}

export function fakeSession(role: Role = 'Reception', overrides: Partial<Session> = {}): Session {
  const name = overrides.name ?? 'María José Pérez';
  const email = overrides.email ?? 'maria.perez@citadent.test';
  const userId = overrides.userId ?? 'u-session';
  return {
    accessToken: fakeToken({ sub: userId, name, email, role }),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    role,
    userId,
    name,
    email,
    ...overrides,
  };
}

/** Saves a session where `AuthService` looks for it. Call before the service is created. */
export function storeSession(session: Session): void {
  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}
