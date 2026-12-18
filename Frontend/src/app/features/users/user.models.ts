import { Role } from '../../core/auth/auth.models';

/** A user account as the API returns it (`UserDto`): it never carries the password hash. */
export interface User {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: Role;
  readonly isActive: boolean;
}

/** The roles an admin can give with `POST /api/users` and `PUT /api/users/{id}/role`. */
export type StaffRole = Exclude<Role, 'Dentist'>;

export interface UserListFilter {
  readonly includeInactive?: boolean;
  /** Missing: every role. */
  readonly role?: Role | null;
}

/** Body of `POST /api/users`. The password is sent as typed: spaces are part of it. */
export interface CreateUserRequest {
  readonly email: string;
  readonly fullName: string;
  readonly password: string;
  readonly role: StaffRole;
}

/** The limits of `User` in the domain and the minimum password of the API. */
export const USER_LIMITS = {
  email: 150,
  fullName: 160,
  passwordMin: 12,
} as const;
