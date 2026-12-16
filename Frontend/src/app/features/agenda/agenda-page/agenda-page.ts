import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Router } from '@angular/router';
import {
  catchError,
  combineLatest,
  EMPTY,
  finalize,
  map,
  Observable,
  of,
  shareReplay,
  startWith,
  Subject,
  switchMap,
  tap,
} from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { toErrorMessage } from '../../../core/errors/api-error';
import {
  addDays,
  clinicTime,
  clinicToday,
  formatDayLong,
  isClinicDay,
} from '../../../core/time/clinic-date';
import { Dentist, dentistFullName } from '../../catalogs/dentists/dentist.models';
import { DentistsApi } from '../../catalogs/dentists/dentists-api';
import { AgendaItem, APPOINTMENT_STATUS_LABELS } from '../agenda.models';
import { AppointmentsApi } from '../appointments-api';

/** Marks "this dentist's own agenda could not be found" apart from "every dentist" (`null`). */
const NO_OWN_DENTIST = Symbol('no own dentist');

/**
 * The agenda of one clinic day (`/agenda?fecha=yyyy-MM-dd&odontologo=<id>`), in every state.
 * Reception and Admin see every dentist or pick one; a dentist sees only their own agenda.
 */
@Component({
  selector: 'app-agenda-page',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './agenda-page.html',
  styleUrl: './agenda-page.scss',
})
export class AgendaPage {
  private readonly api = inject(AppointmentsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly reload$ = new Subject<void>();

  protected readonly today = clinicToday();
  protected readonly isDentist = this.auth.hasRole('Dentist');

  protected readonly day = signal(this.today);
  protected readonly dentistId = signal<string | null>(null);
  protected readonly dentists = signal<Dentist[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly items = signal<AgendaItem[] | null>(null);

  protected readonly dayLabel = computed(() => formatDayLong(this.day()));
  protected readonly isToday = computed(() => this.day() === this.today);
  /** The dentist column only helps when the agenda mixes several dentists. */
  protected readonly columns = computed(() =>
    this.isDentist || this.dentistId() !== null
      ? ['time', 'patient', 'procedure', 'chair', 'status']
      : ['time', 'patient', 'procedure', 'chair', 'dentist', 'status'],
  );
  protected readonly rows = computed(() =>
    (this.items() ?? []).map((item) => ({
      ...item,
      time: `${clinicTime(item.startsAt)}–${clinicTime(item.endsAt)}`,
      statusLabel: APPOINTMENT_STATUS_LABELS[item.status],
      muted: item.status === 'Cancelled' || item.status === 'NoShow',
    })),
  );
  protected readonly dentistOptions = computed(() =>
    this.dentists().map((dentist) => ({ id: dentist.id, name: dentistFullName(dentist) })),
  );

  constructor() {
    const dentists$ = inject(DentistsApi)
      .list()
      .pipe(
        catchError(() => of<Dentist[]>([])),
        shareReplay(1),
      );
    dentists$.pipe(takeUntilDestroyed()).subscribe((dentists) => this.dentists.set(dentists));

    // A dentist's agenda is fixed to their own record, found by the user id of the session.
    const userId = this.auth.session()?.userId;
    const ownDentist$: Observable<string | typeof NO_OWN_DENTIST | undefined> = this.isDentist
      ? dentists$.pipe(map((list) => list.find((d) => d.userId === userId)?.id ?? NO_OWN_DENTIST))
      : of(undefined);

    combineLatest([this.route.queryParamMap, ownDentist$, this.reload$.pipe(startWith(undefined))])
      .pipe(
        map(([params, own]) => {
          const day = params.get('fecha');
          return {
            day: isClinicDay(day) ? day : this.today,
            dentistId: own === undefined ? params.get('odontologo') : own,
          };
        }),
        tap(({ day, dentistId }) => {
          this.day.set(day);
          this.dentistId.set(typeof dentistId === 'string' ? dentistId : null);
          this.loading.set(true);
          this.loadError.set(null);
        }),
        switchMap(({ day, dentistId }) => {
          if (typeof dentistId === 'symbol') {
            this.items.set(null);
            this.loadError.set(
              'No se encontró tu ficha de odontólogo activa. Consulta con administración.',
            );
            this.loading.set(false);
            return EMPTY;
          }
          return this.api.list(day, day, dentistId).pipe(
            catchError((error: unknown) => {
              this.items.set(null);
              this.loadError.set(toErrorMessage(error));
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((items) => this.items.set(items));
  }

  protected previousDay(): void {
    this.goTo(addDays(this.day(), -1));
  }

  protected nextDay(): void {
    this.goTo(addDays(this.day(), 1));
  }

  protected goToToday(): void {
    this.goTo(this.today);
  }

  protected pickDay(value: string): void {
    if (isClinicDay(value)) {
      this.goTo(value);
    }
  }

  protected pickDentist(dentistId: string | null): void {
    this.navigate({ odontologo: dentistId });
  }

  protected reload(): void {
    this.reload$.next();
  }

  /** Today is the default, so it is left out of the URL. */
  private goTo(day: string): void {
    this.navigate({ fecha: day === this.today ? null : day });
  }

  private navigate(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }
}
