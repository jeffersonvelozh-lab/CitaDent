import { Component, DestroyRef, ElementRef, inject, Injector, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, Observable } from 'rxjs';

import { errorCodeOf, toErrorMessage } from '../../../../core/errors/api-error';
import { focusFirstInvalid } from '../../../../core/forms/focus-first-invalid';
import { requiredText } from '../../../../core/forms/validators';
import { HasUnsavedChanges } from '../../../../shared/unsaved-changes/unsaved-changes.guard';
import {
  Dentist,
  DENTIST_LIMITS,
  dentistFullName,
  toRegisterDentistRequest,
  toUpdateDentistRequest,
} from '../dentist.models';
import { accountEmail } from '../dentist-validators';
import { DentistsApi } from '../dentists-api';

const SNACK_BAR_MS = 4000;
const LIST_URL = '/catalogos/odontologos';

/**
 * Registers a dentist with their user account (`/catalogos/odontologos/nuevo`) or edits their
 * professional data (`/catalogos/odontologos/:id`). The email and the password of an existing
 * dentist are changed in Users.
 */
@Component({
  selector: 'app-dentist-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
  ],
  templateUrl: './dentist-form-page.html',
  styleUrl: './dentist-form-page.scss',
})
export class DentistFormPage implements HasUnsavedChanges {
  private readonly api = inject(DentistsApi);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly listUrl = LIST_URL;
  protected readonly limits = DENTIST_LIMITS;
  protected readonly dentistId = inject(ActivatedRoute).snapshot.paramMap.get('id');
  protected readonly isNew = this.dentistId === null;

  private readonly fb = inject(NonNullableFormBuilder);
  /** The account fields only count when registering; editing leaves them empty and valid. */
  protected readonly form = this.fb.group({
    email: [
      '',
      this.isNew ? [requiredText, Validators.maxLength(DENTIST_LIMITS.email), accountEmail] : [],
    ],
    password: [
      '',
      this.isNew ? [Validators.required, Validators.minLength(DENTIST_LIMITS.passwordMin)] : [],
    ],
    firstName: ['', [requiredText, Validators.maxLength(DENTIST_LIMITS.name)]],
    lastName: ['', [requiredText, Validators.maxLength(DENTIST_LIMITS.name)]],
    licenseNumber: ['', [requiredText, Validators.maxLength(DENTIST_LIMITS.licenseNumber)]],
    specialty: ['', Validators.maxLength(DENTIST_LIMITS.specialty)],
  });

  protected readonly loading = signal(!this.isNew);
  protected readonly loadError = signal<string | null>(null);
  protected readonly dentistName = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly showPassword = signal(false);

  constructor() {
    if (this.dentistId !== null) {
      this.api
        .get(this.dentistId)
        .pipe(
          finalize(() => this.loading.set(false)),
          takeUntilDestroyed(),
        )
        .subscribe({
          next: (dentist) => this.fill(dentist),
          error: (error: unknown) => this.loadError.set(toErrorMessage(error, 'dentist')),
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

    const value = this.form.getRawValue();
    const save$: Observable<Dentist> =
      this.dentistId === null
        ? this.api.register(toRegisterDentistRequest(value))
        : this.api.update(this.dentistId, toUpdateDentistRequest(value));

    this.saving.set(true);
    save$
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.form.markAsPristine();
          this.snackBar.open('Odontólogo guardado.', 'Cerrar', { duration: SNACK_BAR_MS });
          void this.router.navigateByUrl(LIST_URL);
        },
        error: (error: unknown) => this.showSaveError(error),
      });
  }

  protected togglePassword(): void {
    this.showPassword.update((shown) => !shown);
  }

  protected hasError(control: keyof typeof this.form.controls, error: string): boolean {
    const field = this.form.controls[control];
    return field.touched && field.hasError(error);
  }

  protected serverError(control: keyof typeof this.form.controls): string | null {
    const error: unknown = this.form.controls[control].getError('server');
    return typeof error === 'string' ? error : null;
  }

  private fill(dentist: Dentist): void {
    this.dentistName.set(dentistFullName(dentist));
    this.form.patchValue({
      firstName: dentist.firstName,
      lastName: dentist.lastName,
      licenseNumber: dentist.licenseNumber,
      specialty: dentist.specialty ?? '',
    });
  }

  /**
   * DUPLICATE does not say whether the email or the license is taken. Editing does not send the
   * email, so there it can only be the license; registering, the message covers both.
   */
  private showSaveError(error: unknown): void {
    const message = toErrorMessage(error, 'dentist');
    this.errorMessage.set(message);

    if (errorCodeOf(error) === 'DUPLICATE' && !this.isNew) {
      const license = this.form.controls.licenseNumber;
      license.setErrors({ ...license.errors, server: 'Ya existe un odontólogo con esa licencia.' });
      license.markAsTouched();
    }
  }
}
