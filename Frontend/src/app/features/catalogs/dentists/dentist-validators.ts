import { ValidatorFn } from '@angular/forms';

/**
 * The email of a user account, checked like `User` in the backend: one "@" with something before it,
 * a domain with a dot that is neither first nor last, and no spaces. `Validators.email` alone accepts
 * `ana@clinica`, which the backend rejects with a generic VALIDATION. Empty values are left to
 * `requiredText`.
 */
export const accountEmail: ValidatorFn = (control) => {
  const value: unknown = control.value;
  if (typeof value !== 'string' || value.trim() === '') {
    return null;
  }
  const email = value.trim();
  const at = email.indexOf('@');
  const domain = email.slice(at + 1);
  const dot = domain.indexOf('.');
  const valid =
    at > 0 &&
    at === email.lastIndexOf('@') &&
    !/\s/.test(email) &&
    dot > 0 &&
    !domain.endsWith('.');
  return valid ? null : { email: true };
};
