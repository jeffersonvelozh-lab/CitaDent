import { inject, Injector } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';

/** A page with a form that can be left with changes nobody saved. */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/**
 * Asks before leaving a page with unsaved changes; staying is the default.
 * Without a session (it expired, or the API answered 401) it lets the user go to the login.
 * The dialog is loaded only when needed, so Material stays out of the initial bundle.
 */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = async (page) => {
  const auth = inject(AuthService);
  const injector = inject(Injector);

  if (!page.hasUnsavedChanges() || !auth.isAuthenticated()) {
    return true;
  }

  const [{ confirmAction }, { MatDialog }] = await Promise.all([
    import('../confirm-dialog/confirm-dialog'),
    import('@angular/material/dialog'),
  ]);
  return firstValueFrom(
    confirmAction(injector.get(MatDialog), {
      title: 'Cambios sin guardar',
      message: 'Tienes cambios sin guardar. Si sales de esta página, se perderán.',
      confirmText: 'Salir sin guardar',
      cancelText: 'Seguir editando',
    }),
  );
};
