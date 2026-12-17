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

import { errorCodeOf, toErrorMessage } from '../../../core/errors/api-error';
import { requiredText } from '../../../core/forms/validators';
import { clinicTime, clinicDayOf, formatDayLong } from '../../../core/time/clinic-date';
import { AgendaItem, Appointment, CANCEL_REASON_MAX_LENGTH } from '../agenda.models';
import { AppointmentsApi } from '../appointments-api';

/** The API answers VALIDATION when the appointment has already started. */
export const ALREADY_STARTED_MESSAGE =
  'La cita ya empezó y no se puede cancelar. Márcala como completada o como inasistencia.';

export interface CancelAppointmentDialogData {
  readonly appointment: AgendaItem;
}

/** Cancels an appointment with a reason (RN-08); closes with it, or nothing if dismissed. */
@Component({
  selector: 'app-cancel-appointment-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './cancel-appointment-dialog.html',
  styleUrl: './cancel-appointment-dialog.scss',
})
export class CancelAppointmentDialog {
  private readonly api = inject(AppointmentsApi);
  private readonly dialogRef =
    inject<MatDialogRef<CancelAppointmentDialog, Appointment>>(MatDialogRef);
  protected readonly appointment = inject<CancelAppointmentDialogData>(MAT_DIALOG_DATA).appointment;

  protected readonly reasonMaxLength = CANCEL_REASON_MAX_LENGTH;
  protected readonly when = `${formatDayLong(clinicDayOf(this.appointment.startsAt))}, ${clinicTime(
    this.appointment.startsAt,
  )}–${clinicTime(this.appointment.endsAt)}`;
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    reason: ['', [requiredText, Validators.maxLength(CANCEL_REASON_MAX_LENGTH)]],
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

    this.saving.set(true);
    this.dialogRef.disableClose = true;
    this.api
      .cancel(this.appointment.id, this.form.getRawValue().reason.trim())
      .pipe(
        finalize(() => {
          this.saving.set(false);
          this.dialogRef.disableClose = false;
        }),
      )
      .subscribe({
        next: (cancelled) => this.dialogRef.close(cancelled),
        error: (error: unknown) =>
          this.errorMessage.set(
            errorCodeOf(error) === 'VALIDATION'
              ? ALREADY_STARTED_MESSAGE
              : toErrorMessage(error, 'appointment'),
          ),
      });
  }

  protected hasError(error: string): boolean {
    const reason = this.form.controls.reason;
    return reason.touched && reason.hasError(error);
  }
}

export function openCancelAppointmentDialog(
  dialog: MatDialog,
  appointment: AgendaItem,
): Observable<Appointment | undefined> {
  return dialog
    .open<CancelAppointmentDialog, CancelAppointmentDialogData, Appointment>(
      CancelAppointmentDialog,
      { data: { appointment }, width: '32rem', maxWidth: '95vw' },
    )
    .afterClosed();
}
