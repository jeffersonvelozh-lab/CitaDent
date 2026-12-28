import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import { filter, finalize, Observable } from 'rxjs';

import { toErrorMessage } from '../../../core/errors/api-error';
import { requiredText } from '../../../core/forms/validators';
import { clinicDayOf, clinicTime, formatDayLong } from '../../../core/time/clinic-date';
import { confirmAction } from '../../../shared/confirm-dialog/confirm-dialog';
import { ClinicalNotesApi } from '../../patients/clinical-notes/clinical-notes-api';
import {
  ClinicalNote,
  NOTE_TEXT_MAX_LENGTH,
} from '../../patients/clinical-notes/clinical-notes.models';
import { AgendaItem } from '../agenda.models';

export interface VisitNoteDialogData {
  readonly appointment: AgendaItem;
}

/**
 * Writes the clinical note of a completed appointment, for its own dentist; closes with the note, or
 * nothing if dismissed. A note cannot be edited later, so what was written is not lost by accident.
 */
@Component({
  selector: 'app-visit-note-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './visit-note-dialog.html',
  styleUrl: './visit-note-dialog.scss',
})
export class VisitNoteDialog {
  private readonly api = inject(ClinicalNotesApi);
  private readonly dialog = inject(MatDialog);
  private readonly dialogRef = inject<MatDialogRef<VisitNoteDialog, ClinicalNote>>(MatDialogRef);
  protected readonly appointment = inject<VisitNoteDialogData>(MAT_DIALOG_DATA).appointment;

  protected readonly textMaxLength = NOTE_TEXT_MAX_LENGTH;
  protected readonly when = `${formatDayLong(clinicDayOf(this.appointment.startsAt))}, ${clinicTime(
    this.appointment.startsAt,
  )}–${clinicTime(this.appointment.endsAt)}`;
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    text: ['', [requiredText, Validators.maxLength(NOTE_TEXT_MAX_LENGTH)]],
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.updateDisableClose());
  }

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
    this.updateDisableClose();
    this.api
      .add(this.appointment.patientId, {
        text: this.form.controls.text.value.trim(),
        appointmentId: this.appointment.id,
      })
      .pipe(
        finalize(() => {
          this.saving.set(false);
          this.updateDisableClose();
        }),
      )
      .subscribe({
        next: (note) => this.dialogRef.close(note),
        error: (error: unknown) => this.errorMessage.set(toErrorMessage(error, 'appointment')),
      });
  }

  protected dismiss(): void {
    if (!this.hasText()) {
      this.dialogRef.close();
      return;
    }
    confirmAction(this.dialog, {
      title: 'Descartar nota',
      message: 'Lo que escribiste en la nota se perderá.',
      confirmText: 'Descartar',
      cancelText: 'Seguir escribiendo',
    })
      .pipe(filter(Boolean))
      .subscribe(() => this.dialogRef.close());
  }

  private hasText(): boolean {
    return this.form.controls.text.value.trim() !== '';
  }

  /** Escape or a click outside only close the dialog when nothing would be lost. */
  private updateDisableClose(): void {
    this.dialogRef.disableClose = this.saving() || this.hasText();
  }
}

export function openVisitNoteDialog(
  dialog: MatDialog,
  appointment: AgendaItem,
): Observable<ClinicalNote | undefined> {
  return dialog
    .open<VisitNoteDialog, VisitNoteDialogData, ClinicalNote>(VisitNoteDialog, {
      data: { appointment },
      width: '36rem',
      maxWidth: '95vw',
    })
    .afterClosed();
}
