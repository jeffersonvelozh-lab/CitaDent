import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  catchError,
  combineLatest,
  EMPTY,
  filter,
  finalize,
  map,
  Observable,
  startWith,
  Subject,
  switchMap,
  tap,
} from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { toErrorMessage } from '../../../../core/errors/api-error';
import { confirmAction } from '../../../../shared/confirm-dialog/confirm-dialog';
import { Dentist, dentistFullName, scheduleSummary } from '../dentist.models';
import { DentistsApi } from '../dentists-api';

const SNACK_BAR_MS = 4000;

@Component({
  selector: 'app-dentists-page',
  imports: [MatButtonModule, MatCheckboxModule, MatProgressBarModule, MatTableModule, RouterLink],
  templateUrl: './dentists-page.html',
  styleUrl: './dentists-page.scss',
})
export class DentistsPage {
  private readonly api = inject(DentistsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly reload$ = new Subject<void>();

  /** Everyone reads the dentists; only Admin changes them (the API enforces it too). */
  protected readonly canEdit = inject(AuthService).hasRole('Admin');
  protected readonly columns = this.canEdit
    ? ['name', 'license', 'schedule', 'status', 'actions']
    : ['name', 'license', 'schedule', 'status'];

  protected readonly includeInactive = signal(false);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly busyId = signal<string | null>(null);
  protected readonly dentists = signal<Dentist[] | null>(null);

  protected readonly rows = computed(() =>
    (this.dentists() ?? []).map((dentist) => ({
      ...dentist,
      fullName: dentistFullName(dentist),
      schedule: scheduleSummary(dentist.weeklySchedule),
      hasSchedule: dentist.weeklySchedule.length > 0,
    })),
  );

  constructor() {
    combineLatest([
      this.route.queryParamMap.pipe(map((params) => params.get('inactivos') === '1')),
      this.reload$.pipe(startWith(undefined)),
    ])
      .pipe(
        map(([includeInactive]) => includeInactive),
        tap((includeInactive) => {
          this.includeInactive.set(includeInactive);
          this.loading.set(true);
          this.loadError.set(null);
        }),
        switchMap((includeInactive) =>
          this.api.list(includeInactive).pipe(
            catchError((error: unknown) => {
              this.dentists.set(null);
              this.loadError.set(toErrorMessage(error));
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((dentists) => this.dentists.set(dentists));
  }

  protected setIncludeInactive(includeInactive: boolean): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { inactivos: includeInactive ? 1 : null },
      queryParamsHandling: 'merge',
    });
  }

  protected reload(): void {
    this.reload$.next();
  }

  protected deactivate(dentist: Dentist): void {
    confirmAction(this.dialog, {
      title: 'Desactivar odontólogo',
      message: `«${dentistFullName(dentist)}» no podrá iniciar sesión y dejará de ofrecerse al agendar citas. Las citas ya agendadas no cambian, y se puede volver a activar.`,
      confirmText: 'Desactivar',
    })
      .pipe(filter(Boolean))
      .subscribe(() =>
        this.changeState(dentist, this.api.deactivate(dentist.id), 'Odontólogo desactivado.'),
      );
  }

  protected activate(dentist: Dentist): void {
    this.changeState(dentist, this.api.activate(dentist.id), 'Odontólogo activado.');
  }

  private changeState(dentist: Dentist, action$: Observable<void>, message: string): void {
    this.busyId.set(dentist.id);
    this.actionError.set(null);
    action$.pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => {
        this.snackBar.open(message, 'Cerrar', { duration: SNACK_BAR_MS });
        this.reload();
      },
      error: (error: unknown) => this.actionError.set(toErrorMessage(error, 'dentist')),
    });
  }
}
