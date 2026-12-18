import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Router } from '@angular/router';
import {
  catchError,
  combineLatest,
  EMPTY,
  filter,
  finalize,
  map,
  Observable,
  startWith,
  Subject,
  switchMap,
  tap,
} from 'rxjs';

import { Role, ROLE_LABELS, ROLES } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { toErrorMessage } from '../../../core/errors/api-error';
import { confirmAction } from '../../../shared/confirm-dialog/confirm-dialog';
import { openPasswordDialog } from '../password-dialog/password-dialog';
import { openUserDialog } from '../user-dialog/user-dialog';
import { User, UserListFilter } from '../user.models';
import { UsersApi } from '../users-api';

const SNACK_BAR_MS = 4000;

/** The role filter in the URL (`?rol=recepcion`), in Spanish like the rest of the routes. */
const ROLE_SLUGS: Readonly<Record<Role, string>> = {
  Admin: 'administracion',
  Reception: 'recepcion',
  Dentist: 'odontologia',
};

type UserAction = 'edit' | 'password' | 'toReception' | 'toAdmin' | 'deactivate' | 'activate';

const ACTION_LABELS: Readonly<Record<UserAction, string>> = {
  edit: 'Editar datos',
  password: 'Cambiar contraseña',
  toReception: 'Cambiar a Recepción',
  toAdmin: 'Cambiar a Administración',
  deactivate: 'Desactivar',
  activate: 'Activar',
};

interface UserRow {
  readonly user: User;
  readonly roleLabel: string;
  readonly isSelf: boolean;
  readonly actions: readonly UserAction[];
}

/**
 * The user accounts, only for admins (`/usuarios`). Here an admin creates reception and admin
 * accounts, changes the email, name and password of any account, moves reception and admin accounts
 * between both roles and activates or deactivates them. A dentist's name, role and state follow their
 * record in Catálogos. The signed-in admin cannot demote or deactivate their own account from here, so
 * they cannot lock themselves out by mistake; the API keeps at least one active admin.
 */
@Component({
  selector: 'app-users-page',
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatMenuModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './users-page.html',
  styleUrl: './users-page.scss',
})
export class UsersPage {
  private readonly api = inject(UsersApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly reload$ = new Subject<void>();
  private readonly ownId = inject(AuthService).session()?.userId ?? '';

  protected readonly columns = ['name', 'email', 'role', 'status', 'actions'];
  protected readonly roleOptions = ROLES.map((role) => ({ role, label: ROLE_LABELS[role] }));

  protected readonly includeInactive = signal(false);
  protected readonly role = signal<Role | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly busyId = signal<string | null>(null);
  protected readonly users = signal<User[] | null>(null);

  protected readonly rows = computed(() => (this.users() ?? []).map((user) => this.toRow(user)));

  protected readonly emptyMessage = computed(() => {
    const role = this.role();
    const scope = role === null ? 'usuarios' : `usuarios de ${ROLE_LABELS[role]}`;
    return this.includeInactive() ? `No hay ${scope} registrados.` : `No hay ${scope} activos.`;
  });

  constructor() {
    combineLatest([
      this.route.queryParamMap.pipe(
        map((params): UserListFilter => ({
          includeInactive: params.get('inactivos') === '1',
          role: roleFromSlug(params.get('rol')),
        })),
      ),
      this.reload$.pipe(startWith(undefined)),
    ])
      .pipe(
        map(([listFilter]) => listFilter),
        tap((listFilter) => {
          this.includeInactive.set(listFilter.includeInactive ?? false);
          this.role.set(listFilter.role ?? null);
          this.loading.set(true);
          this.loadError.set(null);
        }),
        switchMap((listFilter) =>
          this.api.list(listFilter).pipe(
            catchError((error: unknown) => {
              this.users.set(null);
              this.loadError.set(toErrorMessage(error, 'user'));
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((users) => this.users.set(users));
  }

  protected setIncludeInactive(includeInactive: boolean): void {
    this.navigate({ inactivos: includeInactive ? 1 : null });
  }

  protected setRole(role: Role | null): void {
    this.navigate({ rol: role === null ? null : ROLE_SLUGS[role] });
  }

  protected reload(): void {
    this.reload$.next();
  }

  /** The menu template is untyped (`matMenuContent`), so labels are read through a typed method. */
  protected labelOf(action: UserAction): string {
    return ACTION_LABELS[action];
  }

  protected create(): void {
    this.actionError.set(null);
    openUserDialog(this.dialog, { user: null })
      .pipe(filter((saved): saved is User => saved !== undefined))
      .subscribe(() => {
        this.snackBar.open('Usuario creado.', 'Cerrar', { duration: SNACK_BAR_MS });
        this.reload();
      });
  }

  protected pick(row: UserRow, action: UserAction): void {
    const user = row.user;
    this.actionError.set(null);
    switch (action) {
      case 'edit':
        // Reloads even without a result: the email may be saved before the name failed.
        openUserDialog(this.dialog, { user, isSelf: row.isSelf }).subscribe((saved) => {
          if (saved !== undefined) {
            this.snackBar.open('Datos guardados.', 'Cerrar', { duration: SNACK_BAR_MS });
          }
          this.reload();
        });
        return;
      case 'password':
        openPasswordDialog(this.dialog, { user, isSelf: row.isSelf })
          .pipe(filter(Boolean))
          .subscribe(() =>
            this.snackBar.open('Contraseña cambiada.', 'Cerrar', { duration: SNACK_BAR_MS }),
          );
        return;
      case 'activate':
        this.run(user, this.api.activate(user.id), 'Usuario activado.');
        return;
      case 'deactivate':
        this.confirm(
          {
            title: 'Desactivar usuario',
            message: `«${user.fullName}» ya no podrá iniciar sesión. Si tiene una sesión abierta, la conserva hasta que expire (máximo una hora). Se puede volver a activar.`,
            confirmText: 'Desactivar',
          },
          () => this.run(user, this.api.deactivate(user.id), 'Usuario desactivado.'),
        );
        return;
      case 'toReception':
        this.confirm(
          {
            title: 'Cambiar a Recepción',
            message: `«${user.fullName}» dejará de gestionar usuarios y catálogos. Si tiene una sesión abierta, conserva el acceso de administración hasta que expire (máximo una hora).`,
            confirmText: 'Cambiar a Recepción',
          },
          () =>
            this.run(user, this.api.changeRole(user.id, 'Reception'), 'Rol cambiado a Recepción.'),
        );
        return;
      case 'toAdmin':
        this.confirm(
          {
            title: 'Cambiar a Administración',
            message: `«${user.fullName}» podrá gestionar usuarios, catálogos y todas las citas. El cambio se aplica cuando vuelva a iniciar sesión.`,
            confirmText: 'Cambiar a Administración',
          },
          () =>
            this.run(user, this.api.changeRole(user.id, 'Admin'), 'Rol cambiado a Administración.'),
        );
        return;
    }
  }

  private toRow(user: User): UserRow {
    const isSelf = user.id === this.ownId;
    const actions: UserAction[] = ['edit', 'password'];
    // A dentist's role and state follow their record; the own account is protected from lock-out.
    if (user.role !== 'Dentist' && !isSelf) {
      actions.push(user.role === 'Admin' ? 'toReception' : 'toAdmin');
      actions.push(user.isActive ? 'deactivate' : 'activate');
    }
    return { user, roleLabel: ROLE_LABELS[user.role], isSelf, actions };
  }

  private confirm(data: Parameters<typeof confirmAction>[1], then: () => void): void {
    confirmAction(this.dialog, data).pipe(filter(Boolean)).subscribe(then);
  }

  private run(user: User, action$: Observable<unknown>, message: string): void {
    this.busyId.set(user.id);
    action$.pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => {
        this.snackBar.open(message, 'Cerrar', { duration: SNACK_BAR_MS });
        this.reload();
      },
      error: (error: unknown) => this.actionError.set(toErrorMessage(error, 'user')),
    });
  }

  private navigate(queryParams: Record<string, string | number | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }
}

function roleFromSlug(slug: string | null): Role | null {
  return ROLES.find((role) => ROLE_SLUGS[role] === slug) ?? null;
}
