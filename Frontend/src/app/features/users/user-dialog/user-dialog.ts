import { Component, ElementRef, inject, Injector, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { concatMap, defer, finalize, Observable, of, tap } from 'rxjs';

import { ROLE_LABELS } from '../../../core/auth/auth.models';
import { errorCodeOf, toErrorMessage } from '../../../core/errors/api-error';
import { focusFirstInvalid } from '../../../core/forms/focus-first-invalid';
import { accountEmail, requiredText } from '../../../core/forms/validators';
import { CreateUserRequest, StaffRole, User, USER_LIMITS } from '../user.models';
import { UsersApi } from '../users-api';

export interface UserDialogData {
  /** Null to create a new reception or admin account. */
  readonly user: User | null;
  /** The account is the signed-in user's own. */
  readonly isSelf?: boolean;
}

const STAFF_ROLES: readonly StaffRole[] = ['Reception', 'Admin'];

/**
 * Creates a reception or admin account, or edits the email and the name of any account (a dentist's
 * name follows their record in Catálogos). Editing sends only what changed: the email first, because
 * it is what can be taken (DUPLICATE), then the name. If the email is saved and the name fails, the
 * dialog stays open and a retry sends only the name. Closes with the saved user, or nothing if it
 * was cancelled or nothing changed; the page reloads the list after editing either way, so an email
 * saved before a failed name is not lost from view.
 */
@Component({
  selector: 'app-user-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './user-dialog.html',
  styleUrl: './user-dialog.scss',
})
export class UserDialog {
  private readonly api = inject(UsersApi);
  private readonly dialogRef = inject<MatDialogRef<UserDialog, User>>(MatDialogRef);
  private readonly data = inject<UserDialogData>(MAT_DIALOG_DATA);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  /** The account as the API last returned it; null while creating. */
  private current: User | null = this.data.user;
  /** The email was saved in this dialog, so a later failure is only the name's. */
  private emailSaved = false;
  private step: 'email' | 'name' = 'email';

  protected readonly isNew = this.data.user === null;
  protected readonly isDentist = this.data.user?.role === 'Dentist';
  protected readonly isSelf = this.data.isSelf ?? false;
  protected readonly limits = USER_LIMITS;
  protected readonly roleOptions = STAFF_ROLES.map((role) => ({ role, label: ROLE_LABELS[role] }));
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly showPassword = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    fullName: [
      { value: this.data.user?.fullName ?? '', disabled: this.isDentist },
      [requiredText, Validators.maxLength(USER_LIMITS.fullName)],
    ],
    email: [
      this.data.user?.email ?? '',
      [requiredText, Validators.maxLength(USER_LIMITS.email), accountEmail],
    ],
    // Only for a new account: a disabled control does not count when validating.
    password: [
      { value: '', disabled: !this.isNew },
      [Validators.required, Validators.minLength(USER_LIMITS.passwordMin)],
    ],
    role: [{ value: 'Reception' as StaffRole, disabled: !this.isNew }, Validators.required],
  });

  protected submit(): void {
    if (this.saving()) {
      return;
    }
    this.errorMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstInvalid(this.host, this.injector);
      return;
    }

    const save$ = this.current === null ? this.create() : this.saveChanges(this.current);
    if (save$ === null) {
      this.dialogRef.close(this.emailSaved ? (this.current ?? undefined) : undefined);
      return;
    }

    this.saving.set(true);
    this.dialogRef.disableClose = true;
    save$
      .pipe(
        finalize(() => {
          this.saving.set(false);
          this.dialogRef.disableClose = false;
        }),
      )
      .subscribe({
        next: (saved) => this.dialogRef.close(saved),
        error: (error: unknown) => this.showError(error),
      });
  }

  protected togglePassword(): void {
    this.showPassword.update((shown) => !shown);
  }

  protected hasError(control: 'fullName' | 'email' | 'password', error: string): boolean {
    const field = this.form.controls[control];
    return field.touched && field.hasError(error);
  }

  protected emailServerError(): string | null {
    const error: unknown = this.form.controls.email.getError('server');
    return typeof error === 'string' ? error : null;
  }

  private create(): Observable<User> {
    const value = this.form.getRawValue();
    const request: CreateUserRequest = {
      email: normalizeEmail(value.email),
      fullName: value.fullName.trim(),
      password: value.password,
      role: value.role,
    };
    return this.api.create(request);
  }

  /** Null when nothing changed. */
  private saveChanges(user: User): Observable<User> | null {
    const value = this.form.getRawValue();
    const email = normalizeEmail(value.email);
    const fullName = value.fullName.trim();
    const emailChanged = email !== user.email;
    const nameChanged = !this.isDentist && fullName !== user.fullName;
    if (!emailChanged && !nameChanged) {
      return null;
    }

    const email$ = defer(() => {
      this.step = 'email';
      return emailChanged ? this.api.changeEmail(user.id, email) : of(user);
    }).pipe(
      tap((saved) => {
        this.current = saved;
        this.emailSaved ||= emailChanged;
      }),
    );
    return email$.pipe(
      concatMap((saved) =>
        defer(() => {
          this.step = 'name';
          return nameChanged ? this.api.changeFullName(saved.id, fullName) : of(saved);
        }),
      ),
      tap((saved) => (this.current = saved)),
    );
  }

  private showError(error: unknown): void {
    const message = toErrorMessage(error, 'user');
    this.errorMessage.set(
      this.step === 'name' && this.emailSaved
        ? `El correo se guardó, pero el nombre no. ${message}`
        : message,
    );
    if (errorCodeOf(error) === 'DUPLICATE') {
      const email = this.form.controls.email;
      email.setErrors({ ...email.errors, server: message });
      email.markAsTouched();
      focusFirstInvalid(this.host, this.injector);
    }
  }
}

/** As the backend keeps it: without surrounding spaces and in lower case. */
function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function openUserDialog(
  dialog: MatDialog,
  data: UserDialogData,
): Observable<User | undefined> {
  return dialog
    .open<UserDialog, UserDialogData, User>(UserDialog, {
      data,
      width: '32rem',
      maxWidth: '95vw',
    })
    .afterClosed();
}
