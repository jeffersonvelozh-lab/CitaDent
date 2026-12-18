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
import { finalize, Observable } from 'rxjs';

import { toErrorMessage } from '../../../core/errors/api-error';
import { focusFirstInvalid } from '../../../core/forms/focus-first-invalid';
import { User, USER_LIMITS } from '../user.models';
import { UsersApi } from '../users-api';

export interface PasswordDialogData {
  readonly user: User;
  /** The account is the signed-in user's own. */
  readonly isSelf?: boolean;
}

/**
 * Sets a new password for any account, without the old one. Closes with `true` once saved, or
 * nothing if cancelled. The password is sent as typed: spaces are part of it.
 */
@Component({
  selector: 'app-password-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './password-dialog.html',
  styleUrl: './password-dialog.scss',
})
export class PasswordDialog {
  private readonly api = inject(UsersApi);
  private readonly dialogRef = inject<MatDialogRef<PasswordDialog, boolean>>(MatDialogRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly data = inject<PasswordDialogData>(MAT_DIALOG_DATA);
  protected readonly limits = USER_LIMITS;
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly showPassword = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    password: ['', [Validators.required, Validators.minLength(USER_LIMITS.passwordMin)]],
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

    this.saving.set(true);
    this.dialogRef.disableClose = true;
    this.api
      .resetPassword(this.data.user.id, this.form.getRawValue().password)
      .pipe(
        finalize(() => {
          this.saving.set(false);
          this.dialogRef.disableClose = false;
        }),
      )
      .subscribe({
        next: () => this.dialogRef.close(true),
        error: (error: unknown) => this.errorMessage.set(toErrorMessage(error, 'user')),
      });
  }

  protected togglePassword(): void {
    this.showPassword.update((shown) => !shown);
  }

  protected hasError(error: string): boolean {
    const password = this.form.controls.password;
    return password.touched && password.hasError(error);
  }
}

export function openPasswordDialog(
  dialog: MatDialog,
  data: PasswordDialogData,
): Observable<boolean | undefined> {
  return dialog
    .open<PasswordDialog, PasswordDialogData, boolean>(PasswordDialog, {
      data,
      width: '28rem',
      maxWidth: '95vw',
    })
    .afterClosed();
}
