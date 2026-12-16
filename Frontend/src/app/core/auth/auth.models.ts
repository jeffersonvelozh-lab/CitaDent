export type Role = 'Admin' | 'Reception' | 'Dentist';

export const ROLES: readonly Role[] = ['Admin', 'Reception', 'Dentist'];

export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  Admin: 'Administración',
  Reception: 'Recepción',
  Dentist: 'Odontología',
};

export interface LoginRequest {
  readonly email: string;
  readonly password: string;
}

/** Body of `POST /api/auth/login`. */
export interface LoginResponse {
  readonly accessToken: string;
  readonly tokenType: string;
  readonly expiresAt: string;
  readonly role: Role;
}

/**
 * What the app keeps of a successful login. `userId` (the `sub` claim), `name` and `email` come
 * from the token; `userId` is empty if the token cannot be read.
 */
export interface Session {
  readonly accessToken: string;
  readonly userId: string;
  readonly expiresAt: string;
  readonly role: Role;
  readonly name: string;
  readonly email: string;
}
