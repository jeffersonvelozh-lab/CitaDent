import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Router } from '@angular/router';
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
import { formatDuration, formatUsd } from '../../../../core/format/format';
import { confirmAction } from '../../../../shared/confirm-dialog/confirm-dialog';
import { openProcedureDialog } from '../procedure-dialog/procedure-dialog';
import { Procedure } from '../procedure.models';
import { ProceduresApi } from '../procedures-api';

const SNACK_BAR_MS = 4000;

@Component({
  selector: 'app-procedures-page',
  imports: [MatButtonModule, MatCheckboxModule, MatProgressBarModule, MatTableModule],
  templateUrl: './procedures-page.html',
  styleUrl: './procedures-page.scss',
})
export class ProceduresPage {
  private readonly api = inject(ProceduresApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly reload$ = new Subject<void>();

  /** Everyone reads the catalog; only Admin changes it (the API enforces it too). */
  protected readonly canEdit = inject(AuthService).hasRole('Admin');
  protected readonly columns = this.canEdit
    ? ['name', 'duration', 'price', 'status', 'actions']
    : ['name', 'duration', 'price', 'status'];

  protected readonly includeInactive = signal(false);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly busyId = signal<string | null>(null);
  protected readonly procedures = signal<Procedure[] | null>(null);

  protected readonly rows = computed(() =>
    (this.procedures() ?? []).map((procedure) => ({
      ...procedure,
      duration: formatDuration(procedure.durationMinutes),
      price: formatUsd(procedure.basePrice),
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
              this.procedures.set(null);
              this.loadError.set(toErrorMessage(error));
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((procedures) => this.procedures.set(procedures));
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

  protected openEditor(procedure: Procedure | null): void {
    this.actionError.set(null);
    openProcedureDialog(this.dialog, procedure)
      .pipe(filter((saved): saved is Procedure => saved !== undefined))
      .subscribe(() => {
        this.snackBar.open('Procedimiento guardado.', 'Cerrar', { duration: SNACK_BAR_MS });
        this.reload();
      });
  }

  protected deactivate(procedure: Procedure): void {
    confirmAction(this.dialog, {
      title: 'Desactivar procedimiento',
      message: `«${procedure.name}» dejará de ofrecerse al agendar citas. Las citas ya agendadas no cambian, y se puede volver a activar.`,
      confirmText: 'Desactivar',
    })
      .pipe(filter(Boolean))
      .subscribe(() =>
        this.changeState(
          procedure,
          this.api.deactivate(procedure.id),
          'Procedimiento desactivado.',
        ),
      );
  }

  protected activate(procedure: Procedure): void {
    this.changeState(procedure, this.api.activate(procedure.id), 'Procedimiento activado.');
  }

  private changeState(procedure: Procedure, action$: Observable<void>, message: string): void {
    this.busyId.set(procedure.id);
    this.actionError.set(null);
    action$.pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => {
        this.snackBar.open(message, 'Cerrar', { duration: SNACK_BAR_MS });
        this.reload();
      },
      error: (error: unknown) => this.actionError.set(toErrorMessage(error, 'procedure')),
    });
  }
}
