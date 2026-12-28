import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  catchError,
  EMPTY,
  filter,
  finalize,
  forkJoin,
  startWith,
  Subject,
  switchMap,
  tap,
} from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { toErrorMessage } from '../../../../core/errors/api-error';
import { clinicToday } from '../../../../core/time/clinic-date';
import { confirmAction } from '../../../../shared/confirm-dialog/confirm-dialog';
import { HasUnsavedChanges } from '../../../../shared/unsaved-changes/unsaved-changes.guard';
import { ClinicalNav } from '../../clinical-nav/clinical-nav';
import { Patient, patientSummary } from '../../patient.models';
import { PatientsApi } from '../../patients-api';
import { MedicalHistoryApi } from '../medical-history-api';
import {
  BLOOD_TYPE_LABELS,
  BloodType,
  hasAllergyAlert,
  HISTORY_TEXT_MAX_LENGTH,
  isEmptyHistory,
  MedicalHistory,
  NO_KNOWN_ALLERGIES,
  toHistoryFormValue,
  toHistoryRequest,
} from '../medical-history.models';

const SNACK_BAR_MS = 4000;
const NOT_RECORDED = 'Sin registro';

/**
 * The medical history of a patient (`/pacientes/:id/historia`). Dentists and admins read it; a
 * dentist can also edit it. It opens read only, because saving replaces the whole history and the
 * previous version is not kept.
 */
@Component({
  selector: 'app-medical-history-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    ClinicalNav,
  ],
  templateUrl: './medical-history-page.html',
  styleUrl: './medical-history-page.scss',
})
export class MedicalHistoryPage implements HasUnsavedChanges {
  private readonly patientsApi = inject(PatientsApi);
  private readonly api = inject(MedicalHistoryApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly reload$ = new Subject<void>();
  private readonly today = clinicToday();

  protected readonly patientId = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  /** The API enforces it too. */
  protected readonly canEdit = inject(AuthService).hasRole('Dentist');

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly patient = signal<Patient | null>(null);
  protected readonly history = signal<MedicalHistory | null>(null);
  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);

  protected readonly bloodTypes = Object.entries(BLOOD_TYPE_LABELS) as [BloodType, string][];
  protected readonly textMaxLength = HISTORY_TEXT_MAX_LENGTH;
  protected readonly notRecorded = NOT_RECORDED;
  /** The texts of the form, in the order they are read. */
  protected readonly textFields = [
    {
      name: 'allergies',
      label: 'Alergias',
      hint: `Si ya preguntaste y no tiene, escribe «${NO_KNOWN_ALLERGIES}».`,
    },
    { name: 'medicalConditions', label: 'Antecedentes médicos', hint: '' },
    { name: 'currentMedications', label: 'Medicamentos actuales', hint: '' },
    { name: 'observations', label: 'Observaciones', hint: '' },
  ] as const;

  protected readonly form = inject(NonNullableFormBuilder).group({
    bloodType: ['' as BloodType | ''],
    allergies: ['', Validators.maxLength(HISTORY_TEXT_MAX_LENGTH)],
    medicalConditions: ['', Validators.maxLength(HISTORY_TEXT_MAX_LENGTH)],
    currentMedications: ['', Validators.maxLength(HISTORY_TEXT_MAX_LENGTH)],
    observations: ['', Validators.maxLength(HISTORY_TEXT_MAX_LENGTH)],
  });

  protected readonly subtitle = computed(() => {
    const patient = this.patient();
    return patient === null ? '' : patientSummary(patient, this.today);
  });
  protected readonly isEmpty = computed(() => {
    const history = this.history();
    return history !== null && isEmptyHistory(history);
  });
  protected readonly fields = computed(() => {
    const history = this.history();
    if (history === null) {
      return [];
    }
    return [
      {
        label: 'Tipo de sangre',
        value: history.bloodType === null ? null : BLOOD_TYPE_LABELS[history.bloodType],
        alert: false,
      },
      ...this.textFields.map(({ name, label }) => ({
        label,
        value: history[name],
        alert: name === 'allergies' && hasAllergyAlert(history.allergies),
      })),
    ];
  });

  constructor() {
    this.reload$
      .pipe(
        startWith(undefined),
        tap(() => {
          this.loading.set(true);
          this.loadError.set(null);
        }),
        switchMap(() =>
          forkJoin([this.patientsApi.get(this.patientId), this.api.get(this.patientId)]).pipe(
            catchError((error: unknown) => {
              this.loadError.set(toErrorMessage(error, 'patient'));
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(([patient, history]) => {
        this.patient.set(patient);
        this.history.set(history);
      });
  }

  hasUnsavedChanges(): boolean {
    return this.editing() && this.form.dirty;
  }

  protected retry(): void {
    this.reload$.next();
  }

  protected edit(): void {
    const history = this.history();
    if (history === null) {
      return;
    }
    this.form.reset(toHistoryFormValue(history));
    this.saveError.set(null);
    this.editing.set(true);
    this.focus('mat-select');
  }

  protected cancel(): void {
    if (!this.form.dirty) {
      this.stopEditing();
      return;
    }
    confirmAction(this.dialog, {
      title: 'Descartar cambios',
      message: 'Lo que cambiaste en la historia clínica se perderá.',
      confirmText: 'Descartar',
      cancelText: 'Seguir editando',
    })
      .pipe(filter(Boolean), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.stopEditing());
  }

  protected submit(): void {
    if (this.saving()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.saveError.set('Revisa los campos marcados.');
      return;
    }

    this.saveError.set(null);
    this.saving.set(true);
    this.api
      .save(this.patientId, toHistoryRequest(this.form.getRawValue()))
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (saved) => {
          this.history.set(saved);
          this.stopEditing();
          this.snackBar.open('Historia clínica guardada.', 'Cerrar', { duration: SNACK_BAR_MS });
        },
        error: (error: unknown) => this.saveError.set(toErrorMessage(error, 'patient')),
      });
  }

  private stopEditing(): void {
    this.editing.set(false);
    this.focus('.edit');
  }

  /** The button that had the focus disappears when the view changes, so the focus is moved. */
  private focus(selector: string): void {
    afterNextRender(
      { read: () => this.host.querySelector<HTMLElement>(selector)?.focus() },
      { injector: this.injector },
    );
  }
}
