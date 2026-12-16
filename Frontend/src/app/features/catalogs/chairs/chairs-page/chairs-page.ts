import { Component, inject, signal } from '@angular/core';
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
import { confirmAction } from '../../../../shared/confirm-dialog/confirm-dialog';
import { openChairDialog } from '../chair-dialog/chair-dialog';
import { Chair } from '../chair.models';
import { ChairsApi } from '../chairs-api';

const SNACK_BAR_MS = 4000;

@Component({
  selector: 'app-chairs-page',
  imports: [MatButtonModule, MatCheckboxModule, MatProgressBarModule, MatTableModule],
  templateUrl: './chairs-page.html',
  styleUrl: './chairs-page.scss',
})
export class ChairsPage {
  private readonly api = inject(ChairsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly reload$ = new Subject<void>();

  /** Everyone reads the chairs; only Admin changes them (the API enforces it too). */
  protected readonly canEdit = inject(AuthService).hasRole('Admin');
  protected readonly columns = this.canEdit ? ['name', 'status', 'actions'] : ['name', 'status'];

  protected readonly includeInactive = signal(false);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly busyId = signal<string | null>(null);
  protected readonly chairs = signal<Chair[] | null>(null);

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
              this.chairs.set(null);
              this.loadError.set(toErrorMessage(error));
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((chairs) => this.chairs.set(chairs));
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

  protected openEditor(chair: Chair | null): void {
    this.actionError.set(null);
    openChairDialog(this.dialog, chair)
      .pipe(filter((saved): saved is Chair => saved !== undefined))
      .subscribe(() => {
        this.snackBar.open('Sillón guardado.', 'Cerrar', { duration: SNACK_BAR_MS });
        this.reload();
      });
  }

  protected deactivate(chair: Chair): void {
    confirmAction(this.dialog, {
      title: 'Desactivar sillón',
      message: `«${chair.name}» dejará de ofrecerse al agendar citas. Las citas ya agendadas no cambian, y se puede volver a activar.`,
      confirmText: 'Desactivar',
    })
      .pipe(filter(Boolean))
      .subscribe(() =>
        this.changeState(chair, this.api.deactivate(chair.id), 'Sillón desactivado.'),
      );
  }

  protected activate(chair: Chair): void {
    this.changeState(chair, this.api.activate(chair.id), 'Sillón activado.');
  }

  private changeState(chair: Chair, action$: Observable<void>, message: string): void {
    this.busyId.set(chair.id);
    this.actionError.set(null);
    action$.pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => {
        this.snackBar.open(message, 'Cerrar', { duration: SNACK_BAR_MS });
        this.reload();
      },
      error: (error: unknown) => this.actionError.set(toErrorMessage(error, 'chair')),
    });
  }
}
