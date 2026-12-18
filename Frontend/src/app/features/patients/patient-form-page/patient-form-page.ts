import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatRadioModule } from '@angular/material/radio';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { filter, finalize, Observable, startWith } from 'rxjs';

import { errorCodeOf, toErrorMessage } from '../../../core/errors/api-error';
import { focusFirstInvalid } from '../../../core/forms/focus-first-invalid';
import { requiredText } from '../../../core/forms/validators';
import { ageOn, clinicToday } from '../../../core/time/clinic-date';
import { confirmAction } from '../../../shared/confirm-dialog/confirm-dialog';
import { HasUnsavedChanges } from '../../../shared/unsaved-changes/unsaved-changes.guard';
import {
  DOCUMENT_TYPE_LABELS,
  DocumentType,
  Patient,
  toPatientFormValue,
  toPatientRequest,
} from '../patient.models';
import {
  documentNumberValidator,
  guardianRequiredForMinor,
  isMinor,
  notInFuture,
} from '../patient-validators';
import { PatientsApi } from '../patients-api';

const SNACK_BAR_MS = 4000;

/** Creates a patient (`/pacientes/nuevo`) or edits one (`/pacientes/:id`). */
@Component({
  selector: 'app-patient-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatRadioModule,
  ],
  templateUrl: './patient-form-page.html',
  styleUrl: './patient-form-page.scss',
})
export class PatientFormPage implements HasUnsavedChanges {
  private readonly api = inject(PatientsApi);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  protected readonly today = clinicToday();

  protected readonly patientId = inject(ActivatedRoute).snapshot.paramMap.get('id');
  protected readonly isNew = this.patientId === null;
  protected readonly documentTypes = Object.entries(DOCUMENT_TYPE_LABELS) as [
    DocumentType,
    string,
  ][];

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      documentType: ['Cedula' as DocumentType],
      documentNumber: ['', [requiredText, Validators.maxLength(20), documentNumberValidator]],
      firstName: ['', [requiredText, Validators.maxLength(80)]],
      lastName: ['', [requiredText, Validators.maxLength(80)]],
      birthDate: ['', [Validators.required, notInFuture(() => this.today)]],
      phone: ['', Validators.maxLength(20)],
      email: ['', [Validators.email, Validators.maxLength(150)]],
      address: ['', Validators.maxLength(200)],
      guardianName: ['', Validators.maxLength(160)],
      guardianPhone: ['', Validators.maxLength(20)],
    },
    { validators: guardianRequiredForMinor(() => this.today) },
  );

  protected readonly loading = signal(!this.isNew);
  protected readonly loadError = signal<string | null>(null);
  protected readonly patient = signal<Patient | null>(null);
  protected readonly saving = signal(false);
  protected readonly changingState = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  private readonly birthDate = toSignal(
    this.form.controls.birthDate.valueChanges.pipe(startWith(this.form.controls.birthDate.value)),
    { requireSync: true },
  );
  protected readonly minor = computed(() => isMinor(this.birthDate(), this.today));
  protected readonly ageLabel = computed(() => {
    const birthDate = this.birthDate();
    if (this.form.controls.birthDate.invalid || !birthDate) {
      return null;
    }
    const age = ageOn(birthDate, this.today);
    const years = age === 1 ? '1 año' : `${age} años`;
    return this.minor() ? `${years} · menor de edad` : years;
  });

  /** RN-12 is an error of the whole form: these make the guardian fields show it. */
  protected readonly guardianNameMatcher = this.guardianMatcher('name');
  protected readonly guardianPhoneMatcher = this.guardianMatcher('phone');

  constructor() {
    // The number is checked against the chosen type.
    this.form.controls.documentType.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.documentNumber.updateValueAndValidity());

    if (this.patientId !== null) {
      this.api
        .get(this.patientId)
        .pipe(
          finalize(() => this.loading.set(false)),
          takeUntilDestroyed(),
        )
        .subscribe({
          next: (patient) => {
            this.patient.set(patient);
            this.form.setValue(toPatientFormValue(patient));
          },
          error: (error: unknown) => this.loadError.set(toErrorMessage(error, 'patient')),
        });
    }
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected submit(): void {
    if (this.saving() || this.loading()) {
      return;
    }
    this.errorMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Revisa los campos marcados.');
      focusFirstInvalid(this.host, this.injector);
      return;
    }

    const request = toPatientRequest(this.form.getRawValue());
    const save$: Observable<Patient> =
      this.patientId === null ? this.api.create(request) : this.api.update(this.patientId, request);

    this.saving.set(true);
    save$
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (saved) => {
          this.form.markAsPristine();
          this.snackBar.open('Paciente guardado.', 'Cerrar', { duration: SNACK_BAR_MS });
          void this.router.navigate(['/pacientes'], {
            queryParams: { term: saved.documentNumber },
          });
        },
        error: (error: unknown) => this.showSaveError(error),
      });
  }

  protected deactivate(): void {
    const patient = this.patient();
    if (patient === null || this.changingState()) {
      return;
    }
    confirmAction(this.dialog, {
      title: 'Desactivar paciente',
      message: `${patient.firstName} ${patient.lastName} dejará de aparecer en la lista y no se le podrán agendar citas. Sus datos y su historial se conservan, y se puede volver a activar.`,
      confirmText: 'Desactivar',
    })
      .pipe(filter(Boolean), takeUntilDestroyed(this.destroyRef))
      .subscribe(() =>
        this.changeState(this.api.deactivate(patient.id), false, 'Paciente desactivado.'),
      );
  }

  protected activate(): void {
    const patient = this.patient();
    if (patient !== null && !this.changingState()) {
      this.changeState(this.api.activate(patient.id), true, 'Paciente activado.');
    }
  }

  protected hasError(control: keyof typeof this.form.controls, error: string): boolean {
    const field = this.form.controls[control];
    return field.touched && field.hasError(error);
  }

  protected guardianMissing(field: 'name' | 'phone'): boolean {
    const error = this.form.errors?.['guardianRequired'] as
      { name: boolean; phone: boolean } | undefined;
    const control =
      field === 'name' ? this.form.controls.guardianName : this.form.controls.guardianPhone;
    return (
      error !== undefined &&
      error[field] &&
      (control.touched || this.form.controls.birthDate.touched)
    );
  }

  protected serverError(control: keyof typeof this.form.controls): string | null {
    const error: unknown = this.form.controls[control].getError('server');
    return typeof error === 'string' ? error : null;
  }

  private changeState(action$: Observable<void>, isActive: boolean, message: string): void {
    this.changingState.set(true);
    this.errorMessage.set(null);
    action$
      .pipe(
        finalize(() => this.changingState.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.patient.update((patient) => (patient ? { ...patient, isActive } : patient));
          this.snackBar.open(message, 'Cerrar', { duration: SNACK_BAR_MS });
        },
        error: (error: unknown) => this.errorMessage.set(toErrorMessage(error, 'patient')),
      });
  }

  /** The message goes on top; the field it is about is marked too. */
  private showSaveError(error: unknown): void {
    const message = toErrorMessage(error, 'patient');
    this.errorMessage.set(message);

    const code = errorCodeOf(error);
    if (code === 'RN-10' || code === 'DUPLICATE') {
      this.markServerError('documentNumber', message);
    } else if (code === 'RN-12') {
      this.markServerError('guardianName', message);
      this.markServerError('guardianPhone', message);
    }
  }

  private guardianMatcher(field: 'name' | 'phone'): ErrorStateMatcher {
    return {
      isErrorState: (control) =>
        this.guardianMissing(field) || (!!control?.invalid && control.touched),
    };
  }

  private markServerError(control: keyof typeof this.form.controls, message: string): void {
    const field = this.form.controls[control];
    field.setErrors({ ...field.errors, server: message });
    field.markAsTouched();
  }
}
