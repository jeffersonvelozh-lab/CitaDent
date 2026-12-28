import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  catchError,
  EMPTY,
  filter,
  finalize,
  forkJoin,
  map,
  startWith,
  Subject,
  switchMap,
  tap,
} from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { toErrorMessage } from '../../../../core/errors/api-error';
import { ageOn, clinicToday, formatDateTime } from '../../../../core/time/clinic-date';
import { DOCUMENT_TYPE_LABELS, Patient } from '../../patient.models';
import { isMinor } from '../../patient-validators';
import { PatientsApi } from '../../patients-api';
import { OdontogramApi } from '../odontogram-api';
import { OdontogramChart } from '../odontogram-chart/odontogram-chart';
import {
  conditionLabel,
  isPrimaryTooth,
  isTooth,
  Odontogram,
  partLabel,
  SURFACES,
  ToothCondition,
  ToothSurface,
} from '../odontogram.models';
import { openRecordConditionDialog } from '../record-condition-dialog/record-condition-dialog';

const SNACK_BAR_MS = 4000;

/**
 * The odontogram of a patient (`/pacientes/:id/odontograma`). `?pieza=16` picks a tooth. Every role
 * reads it; only dentists record changes.
 */
@Component({
  selector: 'app-odontogram-page',
  imports: [RouterLink, MatButtonModule, MatCheckboxModule, MatProgressBarModule, OdontogramChart],
  templateUrl: './odontogram-page.html',
  styleUrl: './odontogram-page.scss',
})
export class OdontogramPage {
  private readonly patientsApi = inject(PatientsApi);
  private readonly api = inject(OdontogramApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reload$ = new Subject<void>();
  private readonly refresh$ = new Subject<void>();
  private readonly today = clinicToday();
  private readonly patientId = this.route.snapshot.paramMap.get('id') ?? '';

  /** The API enforces it too. */
  protected readonly canRecord = inject(AuthService).hasRole('Dentist');
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  /** True when a change was saved but the odontogram on screen could not be updated. */
  protected readonly outdated = signal(false);
  protected readonly patient = signal<Patient | null>(null);
  protected readonly odontogram = signal<Odontogram | null>(null);
  protected readonly showPrimary = signal(false);

  /** From the URL; anything that is not an FDI number is ignored. */
  protected readonly selected = toSignal(
    this.route.queryParamMap.pipe(map((params) => toTooth(params.get('pieza')))),
    { requireSync: true },
  );

  protected readonly subtitle = computed(() => {
    const patient = this.patient();
    if (patient === null) {
      return '';
    }
    const age = ageOn(patient.birthDate, this.today);
    return [
      `${patient.firstName} ${patient.lastName}`,
      `${DOCUMENT_TYPE_LABELS[patient.documentType]} ${patient.documentNumber}`,
      age === 1 ? '1 año' : `${age} años`,
      ...(patient.isActive ? [] : ['inactivo']),
    ].join(' · ');
  });

  protected readonly detail = computed(() => {
    const odontogram = this.odontogram();
    const tooth = this.selected();
    if (odontogram === null || tooth === null) {
      return null;
    }
    const current = odontogram.current.filter((entry) => entry.tooth === tooth);
    return {
      tooth,
      states: [null, ...SURFACES].map((surface) => {
        const condition = current.find((entry) => entry.surface === surface)?.condition ?? null;
        return {
          surface,
          name: partLabel(tooth, surface),
          condition,
          label: conditionLabel(condition),
        };
      }),
      // Newest first: the last change is what the dentist looks for.
      history: odontogram.history
        .filter((entry) => entry.tooth === tooth)
        .map((entry) => ({
          id: entry.id,
          what: `${partLabel(tooth, entry.surface)}: ${conditionLabel(entry.condition)}`,
          who: entry.dentistName,
          when: formatDateTime(entry.recordedAt),
        }))
        .reverse(),
    };
  });

  constructor() {
    this.reload$
      .pipe(
        startWith(undefined),
        tap(() => {
          this.loading.set(true);
          this.errorMessage.set(null);
        }),
        switchMap(() =>
          forkJoin([this.patientsApi.get(this.patientId), this.api.get(this.patientId)]).pipe(
            catchError((error: unknown) => {
              this.errorMessage.set(toErrorMessage(error, 'patient'));
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(([patient, odontogram]) => {
        this.patient.set(patient);
        this.odontogram.set(odontogram);
        const selected = this.selected();
        this.showPrimary.set(
          isMinor(patient.birthDate, this.today) ||
            odontogram.history.some((entry) => isPrimaryTooth(entry.tooth)) ||
            (selected !== null && isPrimaryTooth(selected)),
        );
      });

    // After recording: the chart stays on screen, with the same tooth and the same rows.
    this.refresh$
      .pipe(
        switchMap(() =>
          this.api.get(this.patientId).pipe(
            catchError(() => {
              this.outdated.set(true);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((odontogram) => {
        this.odontogram.set(odontogram);
        this.outdated.set(false);
      });
  }

  protected record(
    tooth: number,
    surface: ToothSurface | null,
    current: ToothCondition | null,
  ): void {
    openRecordConditionDialog(this.dialog, { patientId: this.patientId, tooth, surface, current })
      .pipe(
        filter((entry) => entry !== undefined),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.snackBar.open('Cambio registrado.', 'Cerrar', { duration: SNACK_BAR_MS });
        this.refresh(); // The whole odontogram, to bring what a colleague may have recorded too.
      });
  }

  protected refresh(): void {
    this.refresh$.next();
  }

  /** Clicking the selected tooth again clears the selection. */
  protected toggleTooth(tooth: number): void {
    this.select(tooth === this.selected() ? null : tooth);
  }

  protected setShowPrimary(show: boolean): void {
    this.showPrimary.set(show);
    const selected = this.selected();
    if (!show && selected !== null && isPrimaryTooth(selected)) {
      this.select(null); // The detail of a tooth that is no longer drawn would be confusing.
    }
  }

  protected retry(): void {
    this.reload$.next();
  }

  private select(tooth: number | null): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { pieza: tooth },
      queryParamsHandling: 'merge',
      replaceUrl: true, // Going through the teeth should not fill the browser's history.
    });
  }
}

function toTooth(value: string | null): number | null {
  if (value === null || !/^\d{2}$/.test(value)) {
    return null;
  }
  const tooth = Number(value);
  return isTooth(tooth) ? tooth : null;
}
