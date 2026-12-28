import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatRadioModule } from '@angular/material/radio';
import { finalize, Observable } from 'rxjs';

import { toErrorMessage } from '../../../../core/errors/api-error';
import { OdontogramApi } from '../odontogram-api';
import {
  conditionLabel,
  CONDITIONS,
  OdontogramEntry,
  partLabel,
  SURFACE_CONDITIONS,
  ToothCondition,
  ToothSurface,
  WHOLE_TOOTH_CONDITIONS,
} from '../odontogram.models';

export interface RecordConditionDialogData {
  readonly patientId: string;
  readonly tooth: number;
  /** Null for the whole tooth. */
  readonly surface: ToothSurface | null;
  /** Null when nothing was recorded there yet. */
  readonly current: ToothCondition | null;
}

/**
 * Records a new condition for a surface or a whole tooth; closes with the entry, or nothing if
 * dismissed. It only offers the conditions the API accepts for that part, except the current one.
 */
@Component({
  selector: 'app-record-condition-dialog',
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatRadioModule],
  templateUrl: './record-condition-dialog.html',
  styleUrl: './record-condition-dialog.scss',
})
export class RecordConditionDialog {
  private readonly api = inject(OdontogramApi);
  private readonly dialogRef =
    inject<MatDialogRef<RecordConditionDialog, OdontogramEntry>>(MatDialogRef);
  private readonly data = inject<RecordConditionDialogData>(MAT_DIALOG_DATA);

  protected readonly title = `Pieza ${this.data.tooth} · ${partLabel(this.data.tooth, this.data.surface)}`;
  protected readonly currentLabel = conditionLabel(this.data.current);
  protected readonly options = (this.data.surface === null
    ? WHOLE_TOOTH_CONDITIONS
    : SURFACE_CONDITIONS
  ).map((value) => ({
    value,
    ...CONDITIONS[value],
    isCurrent: value === this.data.current,
  }));

  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly form = new FormGroup({
    condition: new FormControl<ToothCondition | null>(null, Validators.required),
  });

  protected submit(): void {
    if (this.saving()) {
      return;
    }
    const condition = this.form.getRawValue().condition;
    if (condition === null) {
      this.errorMessage.set('Elige el nuevo estado.');
      return;
    }

    this.errorMessage.set(null);
    this.saving.set(true);
    this.dialogRef.disableClose = true;
    this.api
      .record(this.data.patientId, {
        tooth: this.data.tooth,
        surface: this.data.surface,
        condition,
      })
      .pipe(
        finalize(() => {
          this.saving.set(false);
          this.dialogRef.disableClose = false;
        }),
      )
      .subscribe({
        next: (entry) => this.dialogRef.close(entry),
        error: (error: unknown) => this.errorMessage.set(toErrorMessage(error, 'patient')),
      });
  }
}

export function openRecordConditionDialog(
  dialog: MatDialog,
  data: RecordConditionDialogData,
): Observable<OdontogramEntry | undefined> {
  return dialog
    .open<RecordConditionDialog, RecordConditionDialogData, OdontogramEntry>(
      RecordConditionDialog,
      { data, width: '28rem', maxWidth: '95vw' },
    )
    .afterClosed();
}
