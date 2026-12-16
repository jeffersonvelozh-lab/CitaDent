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
import { integer, maxDecimals, requiredText } from '../../../../core/forms/validators';
import {
  Procedure,
  PROCEDURE_DESCRIPTION_MAX_LENGTH,
  PROCEDURE_MAX_DURATION_MINUTES,
  PROCEDURE_MAX_PRICE,
  PROCEDURE_NAME_MAX_LENGTH,
  ProcedureRequest,
} from '../procedure.models';
import { ProceduresApi } from '../procedures-api';

export interface ProcedureDialogData {
  /** Null to create a new procedure. */
  readonly procedure: Procedure | null;
}

/** Creates or edits a procedure; closes with the saved procedure, or nothing if cancelled. */
@Component({
  selector: 'app-procedure-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './procedure-dialog.html',
  styleUrl: './procedure-dialog.scss',
})
export class ProcedureDialog {
  private readonly api = inject(ProceduresApi);
  private readonly dialogRef = inject<MatDialogRef<ProcedureDialog, Procedure>>(MatDialogRef);
  private readonly procedure = inject<ProcedureDialogData>(MAT_DIALOG_DATA).procedure;

  protected readonly isNew = this.procedure === null;
  protected readonly limits = {
    name: PROCEDURE_NAME_MAX_LENGTH,
    description: PROCEDURE_DESCRIPTION_MAX_LENGTH,
    duration: PROCEDURE_MAX_DURATION_MINUTES,
  };
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly form = this.fb.group({
    name: [
      this.procedure?.name ?? '',
      [requiredText, Validators.maxLength(PROCEDURE_NAME_MAX_LENGTH)],
    ],
    description: [
      this.procedure?.description ?? '',
      Validators.maxLength(PROCEDURE_DESCRIPTION_MAX_LENGTH),
    ],
    durationMinutes: this.fb.control<number | null>(this.procedure?.durationMinutes ?? null, [
      Validators.required,
      integer,
      Validators.min(1),
      Validators.max(PROCEDURE_MAX_DURATION_MINUTES),
    ]),
    basePrice: this.fb.control<number | null>(this.procedure?.basePrice ?? null, [
      Validators.required,
      Validators.min(0),
      Validators.max(PROCEDURE_MAX_PRICE),
      maxDecimals(2),
    ]),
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

    const value = this.form.getRawValue();
    const request: ProcedureRequest = {
      name: value.name.trim(),
      description: value.description.trim() || null,
      durationMinutes: value.durationMinutes!,
      basePrice: value.basePrice!,
    };
    const save$: Observable<Procedure> =
      this.procedure === null
        ? this.api.create(request)
        : this.api.update(this.procedure.id, request);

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
          const message = toErrorMessage(error, 'procedure');
          this.errorMessage.set(message);
          if (errorCodeOf(error) === 'DUPLICATE') {
            const name = this.form.controls.name;
            name.setErrors({ ...name.errors, server: message });
            name.markAsTouched();
          }
        },
      });
  }

  protected hasError(control: keyof typeof this.form.controls, error: string): boolean {
    const field = this.form.controls[control];
    return field.touched && field.hasError(error);
  }

  protected serverError(control: keyof typeof this.form.controls): string | null {
    const error: unknown = this.form.controls[control].getError('server');
    return typeof error === 'string' ? error : null;
  }
}

export function openProcedureDialog(
  dialog: MatDialog,
  procedure: Procedure | null,
): Observable<Procedure | undefined> {
  return dialog
    .open<ProcedureDialog, ProcedureDialogData, Procedure>(ProcedureDialog, {
      data: { procedure },
      width: '32rem',
      maxWidth: '95vw',
    })
    .afterClosed();
}
