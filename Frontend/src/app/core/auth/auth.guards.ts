import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { Role } from './auth.models';
import { AuthService } from './auth.service';

/** Without a valid session, sends the user to the login and remembers where they were going. */
export const authGuard: CanActivateFn = (_route, state) =>
  inject(AuthService).isAuthenticated() ||
  inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });

/** Lets in only the given roles; anyone else goes to the agenda. Use after `authGuard`. */
export function roleGuard(...roles: readonly Role[]): CanActivateFn {
  return () => inject(AuthService).hasRole(...roles) || inject(Router).createUrlTree(['/agenda']);
}

/**
 * Marks the navigation of "Cerrar sesión": the session still exists while the current page is
 * asked whether it can be left (unsaved changes), and it ends only if the user does leave.
 */
export const LOGOUT_NAVIGATION = Symbol('logout');

/** Keeps a signed-in user away from the login page, except while they are logging out. */
export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return (
    !inject(AuthService).isAuthenticated() ||
    router.currentNavigation()?.extras.info === LOGOUT_NAVIGATION ||
    router.createUrlTree(['/agenda'])
  );
};
