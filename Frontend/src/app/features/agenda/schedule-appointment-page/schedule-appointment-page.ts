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
import {
  AbstractControl,
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  catchError,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  EMPTY,
  filter,
  finalize,
  forkJoin,
  map,
  merge,
  Observable,
  of,
  startWith,
  Subject,
  switchMap,
  tap,
} from 'rxjs';

import { errorCodeOf, toErrorMessage } from '../../../core/errors/api-error';
import { focusFirstInvalid } from '../../../core/forms/focus-first-invalid';
import {
  addDays,
  clinicTime,
  clinicToday,
  formatDayLong,
  isClinicDay,
} from '../../../core/time/clinic-date';
import { HasUnsavedChanges } from '../../../shared/unsaved-changes/unsaved-changes.guard';
import { Dentist, dentistFullName } from '../../catalogs/dentists/dentist.models';
import { DentistsApi } from '../../catalogs/dentists/dentists-api';
import { Procedure } from '../../catalogs/procedures/procedure.models';
import { ProceduresApi } from '../../catalogs/procedures/procedures-api';
import { DOCUMENT_TYPE_LABELS, Patient } from '../../patients/patient.models';
import { PatientsApi } from '../../patients/patients-api';
import { AvailableSlot } from '../agenda.models';
import { AppointmentsApi } from '../appointments-api';

export const PATIENT_SEARCH_DEBOUNCE_MS = 300;
const PATIENT_SEARCH_MIN_LENGTH = 2;
const PATIENT_SEARCH_PAGE_SIZE = 10;
const SNACK_BAR_MS = 4000;

interface PatientSearch {
  readonly patients: readonly Patient[];
  /** False when the term is too short to search. */
  readonly searched: boolean;
  readonly failed: boolean;
}

/** Someone else took the time, or it went by, between asking for it and booking it. */
const SLOT_TAKEN_CODES: readonly string[] = ['RN-02', 'RN-03', 'RN-05', 'RN-06'];

/** The patient field holds the text typed until a patient is picked from the list. */
const patientPicked = (control: AbstractControl): ValidationErrors | null =>
  typeof control.value === 'object' && control.value !== null ? null : { patientNotPicked: true };

/**
 * Books an appointment (`/agenda/nueva?fecha=yyyy-MM-dd&odontologo=<id>`): patient, dentist,
 * procedure and day, then one of the free times of `GET /api/appointments/availability` and one of
 * its free chairs. Only Admin and Reception.
 */
@Component({
  selector: 'app-schedule-appointment-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatAutocompleteModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
  ],
  templateUrl: './schedule-appointment-page.html',
  styleUrl: './schedule-appointment-page.scss',
})
export class ScheduleAppointmentPage implements HasUnsavedChanges {
  private readonly api = inject(AppointmentsApi);
  private readonly patientsApi = inject(PatientsApi);
  private readonly dentistsApi = inject(DentistsApi);
  private readonly proceduresApi = inject(ProceduresApi);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly reloadSlots$ = new Subject<void>();
  private readonly reloadCatalogs$ = new Subject<void>();

  protected readonly today = clinicToday();

  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  protected readonly form = inject(NonNullableFormBuilder).group({
    patient: new FormControl<Patient | string>('', {
      nonNullable: true,
      validators: patientPicked,
    }),
    dentistId: [this.query.get('odontologo') ?? '', Validators.required],
    procedureId: ['', Validators.required],
    day: [
      this.initialDay(),
      [
        Validators.required,
        (control: AbstractControl<string>): ValidationErrors | null =>
          control.value && control.value < this.today ? { past: true } : null,
      ],
    ],
  });

  protected readonly dentists = signal<Dentist[]>([]);
  protected readonly procedures = signal<Procedure[]>([]);
  protected readonly catalogsLoading = signal(true);
  protected readonly catalogsError = signal<string | null>(null);

  protected readonly patientOptions = signal<readonly Patient[]>([]);
  /** The last search found nobody (and did not fail): the list says so instead of staying shut. */
  protected readonly patientSearchEmpty = signal(false);
  protected readonly patientSearchFailed = signal(false);

  protected readonly slots = signal<AvailableSlot[] | null>(null);
  protected readonly slotsLoading = signal(false);
  protected readonly slotsError = signal<string | null>(null);
  protected readonly selectedSlot = signal<AvailableSlot | null>(null);
  protected readonly chairId = signal<string | null>(null);

  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  private readonly value = toSignal(
    this.form.valueChanges.pipe(
      startWith(undefined),
      map(() => this.form.getRawValue()),
    ),
    { requireSync: true },
  );

  protected readonly dentistOptions = computed(() =>
    this.dentists().map((dentist) => ({ id: dentist.id, name: dentistFullName(dentist) })),
  );
  protected readonly dayLabel = computed(() =>
    isClinicDay(this.value().day) ? formatDayLong(this.value().day) : '',
  );
  /** There is nothing to book before today. */
  protected readonly isFirstDay = computed(() => this.value().day <= this.today);
  protected readonly slotOptions = computed(() =>
    (this.slots() ?? []).map((slot) => ({
      slot,
      label: `${clinicTime(slot.startsAt)}–${clinicTime(slot.endsAt)}`,
      selected: slot.startsAt === this.selectedSlot()?.startsAt,
    })),
  );
  /** What will be booked, in words, once everything is chosen. */
  protected readonly summary = computed(() => {
    const { patient, dentistId, procedureId } = this.value();
    const slot = this.selectedSlot();
    const chair = slot?.freeChairs.find((c) => c.id === this.chairId());
    const dentist = this.dentistOptions().find((d) => d.id === dentistId);
    const procedure = this.procedures().find((p) => p.id === procedureId);
    if (typeof patient !== 'object' || !slot || !chair || !dentist || !procedure) {
      return null;
    }
    return {
      patient: `${patient.firstName} ${patient.lastName}`,
      dentist: dentist.name,
      procedure: procedure.name,
      when: `${this.dayLabel()}, ${clinicTime(slot.startsAt)}–${clinicTime(slot.endsAt)}`,
      chair: chair.name,
    };
  });

  constructor() {
    this.loadCatalogs();
    this.searchPatients();
    this.loadSlots();
  }

  protected displayPatient = (patient: Patient | string | null): string =>
    typeof patient === 'object' && patient !== null
      ? `${patient.firstName} ${patient.lastName} · ${patientDocument(patient)}`
      : (patient ?? '');

  protected patientDocument = patientDocument;

  protected procedureLabel(procedure: Procedure): string {
    return `${procedure.name} · ${procedure.durationMinutes} min`;
  }

  protected pickSlot(slot: AvailableSlot): void {
    this.selectedSlot.set(slot);
    // Which chair rarely matters: the first free one, which can be changed.
    this.chairId.set(slot.freeChairs[0]?.id ?? null);
    this.errorMessage.set(null);
  }

  protected pickChair(chairId: string): void {
    this.chairId.set(chairId);
  }

  protected previousDay(): void {
    const day = addDays(this.form.controls.day.value, -1);
    this.form.controls.day.setValue(day < this.today ? this.today : day);
  }

  protected nextDay(): void {
    this.form.controls.day.setValue(addDays(this.form.controls.day.value, 1));
  }

  protected reloadSlots(): void {
    this.reloadSlots$.next();
  }

  protected reloadCatalogs(): void {
    this.reloadCatalogs$.next();
  }

  protected hasError(control: keyof typeof this.form.controls, error: string): boolean {
    const field = this.form.controls[control];
    return field.touched && field.hasError(error);
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected submit(): void {
    if (this.saving()) {
      return;
    }
    this.errorMessage.set(null);
    const { patient, dentistId, procedureId } = this.form.getRawValue();
    const slot = this.selectedSlot();
    const chairId = this.chairId();
    if (this.form.invalid || typeof patient !== 'object') {
      this.form.markAllAsTouched();
      this.errorMessage.set('Revisa los campos marcados.');
      focusFirstInvalid(this.host, this.injector);
      return;
    }
    if (slot === null || chairId === null) {
      this.errorMessage.set('Elige un horario libre.');
      return;
    }

    this.saving.set(true);
    this.api
      .schedule({ patientId: patient.id, dentistId, chairId, procedureId, startsAt: slot.startsAt })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.form.markAsPristine();
          this.snackBar.open('Cita agendada.', 'Cerrar', { duration: SNACK_BAR_MS });
          const day = this.form.controls.day.value;
          void this.router.navigate(['/agenda'], {
            queryParams: { fecha: day === this.today ? null : day, odontologo: dentistId },
          });
        },
        error: (error: unknown) => this.showSaveError(error),
      });
  }

  private showSaveError(error: unknown): void {
    const message = toErrorMessage(error);
    const code = errorCodeOf(error);
    if (code !== null && SLOT_TAKEN_CODES.includes(code)) {
      // The free times changed: show what is left instead of the time that failed.
      this.errorMessage.set(`${message} Elige otro horario; la disponibilidad se actualizó.`);
      this.reloadSlots$.next();
    } else {
      this.errorMessage.set(message);
    }
  }

  /** The day of the URL if it is a real day from today on; otherwise today. */
  private initialDay(): string {
    const day = this.query.get('fecha');
    return isClinicDay(day) && day >= this.today ? day : this.today;
  }

  private loadCatalogs(): void {
    this.reloadCatalogs$
      .pipe(
        startWith(undefined),
        tap(() => {
          this.catalogsLoading.set(true);
          this.catalogsError.set(null);
        }),
        switchMap(() =>
          forkJoin([this.dentistsApi.list(), this.proceduresApi.list()]).pipe(
            catchError((error: unknown) => {
              this.catalogsError.set(toErrorMessage(error));
              return EMPTY;
            }),
            finalize(() => this.catalogsLoading.set(false)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(([dentists, procedures]) => {
        this.dentists.set(dentists);
        this.procedures.set(procedures);
      });
  }

  private searchPatients(): void {
    this.form.controls.patient.valueChanges
      .pipe(
        filter((value): value is string => typeof value === 'string'),
        map((value) => value.trim()),
        // No distinctUntilChanged: after a failed search, typing the same term again retries it.
        debounceTime(PATIENT_SEARCH_DEBOUNCE_MS),
        switchMap((term): Observable<PatientSearch> =>
          term.length < PATIENT_SEARCH_MIN_LENGTH
            ? of({ patients: [], searched: false, failed: false })
            : this.patientsApi
                .search({ term, includeInactive: false, page: 1 }, PATIENT_SEARCH_PAGE_SIZE)
                .pipe(
                  map((result) => ({ patients: result.items, searched: true, failed: false })),
                  catchError(() => of({ patients: [], searched: true, failed: true })),
                ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ patients, searched, failed }) => {
        this.patientOptions.set(patients);
        this.patientSearchFailed.set(failed);
        this.patientSearchEmpty.set(searched && !failed && patients.length === 0);
      });
  }

  /** Asks again for the free times when the dentist, the procedure or the day changes. */
  private loadSlots(): void {
    const { dentistId, procedureId, day } = this.form.controls;
    const choice$ = combineLatest([
      dentistId.valueChanges.pipe(startWith(dentistId.value)),
      procedureId.valueChanges.pipe(startWith(procedureId.value)),
      day.valueChanges.pipe(startWith(day.value)),
    ]).pipe(distinctUntilChanged((a, b) => a.every((value, i) => value === b[i])));

    combineLatest([choice$, merge(of(undefined), this.reloadSlots$)])
      .pipe(
        tap(() => {
          this.selectedSlot.set(null);
          this.chairId.set(null);
          this.slotsError.set(null);
        }),
        switchMap(([[dentist, procedure, clinicDay]]) => {
          if (!dentist || !procedure || !isClinicDay(clinicDay) || clinicDay < this.today) {
            this.slots.set(null);
            this.slotsLoading.set(false);
            return EMPTY;
          }
          this.slotsLoading.set(true);
          return this.api.availability(dentist, procedure, clinicDay).pipe(
            catchError((error: unknown) => {
              this.slots.set(null);
              this.slotsError.set(toErrorMessage(error));
              return EMPTY;
            }),
            finalize(() => this.slotsLoading.set(false)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((slots) => this.slots.set(slots));
  }
}

function patientDocument(patient: Patient): string {
  return `${DOCUMENT_TYPE_LABELS[patient.documentType]} ${patient.documentNumber}`;
}
