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
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import {
  catchError,
  combineLatest,
  distinctUntilChanged,
  EMPTY,
  filter,
  finalize,
  forkJoin,
  map,
  of,
  startWith,
  Subject,
  switchMap,
  tap,
} from 'rxjs';

import { PagedResult } from '../../../../core/api/paged-result';
import { AuthService } from '../../../../core/auth/auth.service';
import { toErrorMessage } from '../../../../core/errors/api-error';
import { requiredText } from '../../../../core/forms/validators';
import { provideSpanishPaginator } from '../../../../core/i18n/spanish-paginator-intl';
import { clinicToday, formatDateTime } from '../../../../core/time/clinic-date';
import { confirmAction } from '../../../../shared/confirm-dialog/confirm-dialog';
import { HasUnsavedChanges } from '../../../../shared/unsaved-changes/unsaved-changes.guard';
import { ClinicalNav } from '../../clinical-nav/clinical-nav';
import { Patient, patientSummary } from '../../patient.models';
import { PatientsApi } from '../../patients-api';
import { ClinicalNotesApi } from '../clinical-notes-api';
import { ClinicalNote, NOTE_TEXT_MAX_LENGTH } from '../clinical-notes.models';

const SNACK_BAR_MS = 4000;

/**
 * The clinical notes of a patient (`/pacientes/:id/notas?page=2`), newest first. Dentists and admins
 * read them (RN-15); a dentist also writes notes about no visit. They are never edited or deleted.
 */
@Component({
  selector: 'app-clinical-notes-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    ClinicalNav,
  ],
  providers: [provideSpanishPaginator()],
  templateUrl: './clinical-notes-page.html',
  styleUrl: './clinical-notes-page.scss',
})
export class ClinicalNotesPage implements HasUnsavedChanges {
  private readonly patientsApi = inject(PatientsApi);
  private readonly api = inject(ClinicalNotesApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly reload$ = new Subject<void>();
  private readonly today = clinicToday();
  private page = 1;
  /** True from saving a note until the list shows it, to explain a failure in between. */
  private savedNotShown = false;

  protected readonly patientId = this.route.snapshot.paramMap.get('id') ?? '';
  /** The API enforces it too. */
  protected readonly canWrite = inject(AuthService).hasRole('Dentist');
  protected readonly textMaxLength = NOTE_TEXT_MAX_LENGTH;

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly patient = signal<Patient | null>(null);
  protected readonly result = signal<PagedResult<ClinicalNote> | null>(null);
  protected readonly writing = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    text: ['', [requiredText, Validators.maxLength(NOTE_TEXT_MAX_LENGTH)]],
  });

  protected readonly subtitle = computed(() => {
    const patient = this.patient();
    return patient === null ? '' : patientSummary(patient, this.today);
  });
  protected readonly notes = computed(() =>
    (this.result()?.items ?? []).map((note) => ({
      id: note.id,
      text: note.text,
      writtenAt: formatDateTime(note.writtenAt),
      dentistName: note.dentistName,
      visit:
        note.appointmentStartsAt === null
          ? null
          : `Consulta del ${formatDateTime(note.appointmentStartsAt)}`,
    })),
  );

  constructor() {
    // The URL holds the page, so Back and reload keep it.
    combineLatest([
      this.route.queryParamMap.pipe(map(toPage), distinctUntilChanged()),
      this.reload$.pipe(startWith(undefined)),
    ])
      .pipe(
        tap(([page]) => {
          this.page = page;
          this.loading.set(true);
          this.loadError.set(null);
        }),
        switchMap(([page]) => {
          const patient = this.patient();
          return forkJoin([
            patient === null ? this.patientsApi.get(this.patientId) : of(patient),
            this.api.list(this.patientId, page),
          ]).pipe(
            catchError((error: unknown) => {
              this.result.set(null);
              this.loadError.set(
                this.savedNotShown
                  ? 'La nota se guardó, pero no se pudo actualizar la lista.'
                  : toErrorMessage(error, 'patient'),
              );
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(([patient, result]) => {
        this.patient.set(patient);
        if (result.items.length === 0 && result.totalCount > 0) {
          this.goToPage(Math.ceil(result.totalCount / result.pageSize)); // The URL was past the end.
          return;
        }
        this.savedNotShown = false;
        this.result.set(result);
      });
  }

  hasUnsavedChanges(): boolean {
    return this.writing() && this.form.controls.text.value.trim() !== '';
  }

  protected retry(): void {
    this.reload$.next();
  }

  protected goToPage(page: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: page > 1 ? page : null },
      queryParamsHandling: 'merge',
    });
  }

  protected write(): void {
    this.form.reset();
    this.saveError.set(null);
    this.writing.set(true);
    this.focus('textarea');
  }

  protected cancel(): void {
    if (!this.hasUnsavedChanges()) {
      this.stopWriting();
      return;
    }
    confirmAction(this.dialog, {
      title: 'Descartar nota',
      message: 'Lo que escribiste en la nota se perderá.',
      confirmText: 'Descartar',
      cancelText: 'Seguir escribiendo',
    })
      .pipe(filter(Boolean), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.stopWriting());
  }

  protected submit(): void {
    if (this.saving()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saveError.set(null);
    this.saving.set(true);
    this.api
      .add(this.patientId, { text: this.form.controls.text.value.trim() })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.stopWriting();
          this.snackBar.open('Nota guardada.', 'Cerrar', { duration: SNACK_BAR_MS });
          this.showNewest();
        },
        error: (error: unknown) => this.saveError.set(toErrorMessage(error, 'patient')),
      });
  }

  /** The new note is the first one of the first page. */
  private showNewest(): void {
    this.savedNotShown = true;
    if (this.page === 1) {
      this.reload$.next();
    } else {
      this.goToPage(1);
    }
  }

  private stopWriting(): void {
    this.writing.set(false);
    this.focus('.new');
  }

  /** The button that had the focus disappears when the form opens or closes, so the focus is moved. */
  private focus(selector: string): void {
    afterNextRender(
      { read: () => this.host.querySelector<HTMLElement>(selector)?.focus() },
      { injector: this.injector },
    );
  }
}

function toPage(params: ParamMap): number {
  const page = Number(params.get('page'));
  return Number.isInteger(page) && page > 1 ? page : 1;
}
