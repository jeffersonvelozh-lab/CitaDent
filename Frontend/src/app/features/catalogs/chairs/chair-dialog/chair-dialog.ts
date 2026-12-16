import { Component, inject, signal } from '@angular/core';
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

import { errorCodeOf, toErrorMessage } from '../../../../core/errors/api-error';
import { requiredText } from '../../../../core/forms/validators';
import { Chair, CHAIR_NAME_MAX_LENGTH, ChairRequest } from '../chair.models';
import { ChairsApi } from '../chairs-api';

export interface ChairDialogData {
  /** Null to create a new chair. */
  readonly chair: Chair | null;
}

/** Creates or renames a chair; closes with the saved chair, or nothing if cancelled. */
@Component({
  selector: 'app-chair-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './chair-dialog.html',
  styleUrl: './chair-dialog.scss',
})
export class ChairDialog {
  private readonly api = inject(ChairsApi);
  private readonly dialogRef = inject<MatDialogRef<ChairDialog, Chair>>(MatDialogRef);
  private readonly chair = inject<ChairDialogData>(MAT_DIALOG_DATA).chair;

  protected readonly isNew = this.chair === null;
  protected readonly nameMaxLength = CHAIR_NAME_MAX_LENGTH;
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [this.chair?.name ?? '', [requiredText, Validators.maxLength(CHAIR_NAME_MAX_LENGTH)]],
  });

  protected submit(): void {
    if (this.saving()) {
      return;
    }
    this.errorMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const request: ChairRequest = { name: this.form.getRawValue().name.trim() };
    const save$: Observable<Chair> =
      this.chair === null ? this.api.create(request) : this.api.rename(this.chair.id, request);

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
        error: (error: unknown) => {
          const message = toErrorMessage(error, 'chair');
          this.errorMessage.set(message);
          if (errorCodeOf(error) === 'DUPLICATE') {
            const name = this.form.controls.name;
            name.setErrors({ ...name.errors, server: message });
            name.markAsTouched();
          }
        },
      });
  }

  protected hasError(error: string): boolean {
    const name = this.form.controls.name;
    return name.touched && name.hasError(error);
  }

  protected serverError(): string | null {
    const error: unknown = this.form.controls.name.getError('server');
    return typeof error === 'string' ? error : null;
  }
}

export function openChairDialog(
  dialog: MatDialog,
  chair: Chair | null,
): Observable<Chair | undefined> {
  return dialog
    .open<ChairDialog, ChairDialogData, Chair>(ChairDialog, {
      data: { chair },
      width: '28rem',
      maxWidth: '95vw',
    })
    .afterClosed();
}
