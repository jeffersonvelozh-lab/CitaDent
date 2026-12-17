import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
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
  clinicDayOf,
  clinicToday,
  formatDayLong,
  formatDayShort,
  formatWeekRange,
  isClinicDay,
  startOfWeek,
} from '../../../core/time/clinic-date';
import { Dentist, dentistFullName } from '../../catalogs/dentists/dentist.models';
import { DentistsApi } from '../../catalogs/dentists/dentists-api';
import { AgendaItem } from '../agenda.models';
import { AgendaTable } from '../agenda-table/agenda-table';
import { AppointmentsApi } from '../appointments-api';

/** One clinic day (`day`) or the week, Monday to Sunday, that holds it (`week`). */
export type AgendaView = 'day' | 'week';

/** Marks "this dentist's own agenda could not be found" apart from "every dentist" (`null`). */
const NO_OWN_DENTIST = Symbol('no own dentist');

/**
 * The agenda of one clinic day (`/agenda?fecha=yyyy-MM-dd&odontologo=<id>`), or of the week, Monday
 * to Sunday, that holds that day (`&vista=semana`), in every state. Reception and Admin see every
 * dentist or pick one; a dentist sees only their own agenda.
 */
@Component({
  selector: 'app-agenda-page',
  imports: [
    AgendaTable,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    RouterLink,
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
  /** Booking is for Admin and Reception, as in the API. */
  protected readonly canSchedule = this.auth.hasRole('Admin', 'Reception');

  protected readonly view = signal<AgendaView>('day');
  protected readonly day = signal(this.today);
  protected readonly dentistId = signal<string | null>(null);
  protected readonly dentists = signal<Dentist[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly items = signal<AgendaItem[] | null>(null);

  protected readonly dayLabel = computed(() => formatDayLong(this.day()));
  protected readonly isToday = computed(() => this.day() === this.today);
  protected readonly weekStart = computed(() => startOfWeek(this.day()));
  protected readonly weekLabel = computed(() => formatWeekRange(this.weekStart()));
  /** "Hoy" does nothing when the day, or the week, on screen already holds today. */
  protected readonly showsToday = computed(() =>
    this.view() === 'week' ? this.weekStart() === startOfWeek(this.today) : this.isToday(),
  );
  /** The dentist column only helps when the agenda mixes several dentists. */
  protected readonly showDentist = computed(() => !this.isDentist && this.dentistId() === null);
  /** The seven days of the week on screen, each with its appointments by clinic day of start. */
  protected readonly weekDays = computed(() => {
    const items = this.items() ?? [];
    return Array.from({ length: 7 }, (_, offset) => {
      const day = addDays(this.weekStart(), offset);
      return {
        day,
        label: formatDayShort(day),
        isToday: day === this.today,
        // Today is the default day, so it is left out of the URL.
        query: { vista: null, fecha: day === this.today ? null : day },
        items: items.filter((item) => clinicDayOf(item.startsAt) === day),
      };
    });
  });
  /** "Agendar cita" starts from the day (if not past) and the dentist on screen. */
  protected readonly scheduleQuery = computed(() => ({
    fecha: this.day() > this.today ? this.day() : null,
    odontologo: this.dentistId(),
  }));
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
            view: (params.get('vista') === 'semana' ? 'week' : 'day') as AgendaView,
            day: isClinicDay(day) ? day : this.today,
            dentistId: own === undefined ? params.get('odontologo') : own,
          };
        }),
        tap(({ view, day, dentistId }) => {
          this.view.set(view);
          this.day.set(day);
          this.dentistId.set(typeof dentistId === 'string' ? dentistId : null);
          this.loading.set(true);
          this.loadError.set(null);
        }),
        switchMap(({ view, day, dentistId }) => {
          if (typeof dentistId === 'symbol') {
            this.items.set(null);
            this.loadError.set(
              'No se encontró tu ficha de odontólogo activa. Consulta con administración.',
            );
            this.loading.set(false);
            return EMPTY;
          }
          const from = view === 'week' ? startOfWeek(day) : day;
          const to = view === 'week' ? addDays(from, 6) : day;
          return this.api.list(from, to, dentistId).pipe(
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

  /** One day back in the day view, one week back in the week view. */
  protected previous(): void {
    this.goTo(addDays(this.day(), this.view() === 'week' ? -7 : -1));
  }

  protected next(): void {
    this.goTo(addDays(this.day(), this.view() === 'week' ? 7 : 1));
  }

  /** Keeps the day, so going back to the day view shows the same day. */
  protected pickView(view: AgendaView): void {
    this.navigate({ vista: view === 'week' ? 'semana' : null });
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
