import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute, ParamMap, Params, Router, RouterLink } from '@angular/router';
import {
  catchError,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  EMPTY,
  finalize,
  map,
  startWith,
  Subject,
  switchMap,
  tap,
} from 'rxjs';

import { PagedResult } from '../../../core/api/paged-result';
import { AuthService } from '../../../core/auth/auth.service';
import { toErrorMessage } from '../../../core/errors/api-error';
import { provideSpanishPaginator } from '../../../core/i18n/spanish-paginator-intl';
import { ageOn, clinicToday } from '../../../core/time/clinic-date';
import { DOCUMENT_TYPE_LABELS, Patient, PatientSearch } from '../patient.models';
import { PatientsApi } from '../patients-api';

export const SEARCH_DEBOUNCE_MS = 300;

interface PatientRow {
  readonly id: string;
  readonly fullName: string;
  readonly document: string;
  readonly age: string;
  readonly phone: string;
  readonly isActive: boolean;
}

@Component({
  selector: 'app-patients-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatTableModule,
  ],
  providers: [provideSpanishPaginator()],
  templateUrl: './patients-page.html',
  styleUrl: './patients-page.scss',
})
export class PatientsPage {
  private readonly api = inject(PatientsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly reload$ = new Subject<void>();
  private readonly today = clinicToday();

  /** Only Admin and Reception can create and edit patients (the API enforces it too). */
  protected readonly canEdit = inject(AuthService).hasRole('Admin', 'Reception');
  protected readonly columns = [
    'fullName',
    'document',
    'age',
    'phone',
    'status',
    'clinical',
  ] as const;
  protected readonly searchControl = new FormControl('', { nonNullable: true });
  protected readonly search = signal<PatientSearch>({ term: '', includeInactive: false, page: 1 });
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly result = signal<PagedResult<Patient> | null>(null);

  protected readonly rows = computed(() =>
    (this.result()?.items ?? []).map((patient) => this.toRow(patient)),
  );
  protected readonly countLabel = computed(() => {
    const total = this.result()?.totalCount ?? 0;
    return total === 1 ? '1 paciente' : `${total} pacientes`;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);

    // The URL holds the search: Back, reload and the login's returnUrl keep it.
    combineLatest([
      this.route.queryParamMap.pipe(map(toSearch)),
      this.reload$.pipe(startWith(undefined)),
    ])
      .pipe(
        map(([search]) => search),
        tap((search) => {
          this.search.set(search);
          this.searchControl.setValue(search.term, { emitEvent: false });
          this.loading.set(true);
          this.errorMessage.set(null);
        }),
        switchMap((search) =>
          this.api.search(search).pipe(
            catchError((error: unknown) => {
              this.result.set(null);
              this.errorMessage.set(toErrorMessage(error));
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          ),
        ),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((result) => this.result.set(result));

    this.searchControl.valueChanges
      .pipe(
        debounceTime(SEARCH_DEBOUNCE_MS),
        map((term) => term.trim()),
        distinctUntilChanged(),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((term) => {
        if (term !== this.search().term) {
          this.navigate({ term: term || null, page: null });
        }
      });
  }

  protected setIncludeInactive(includeInactive: boolean): void {
    this.navigate({ inactivos: includeInactive ? 1 : null, page: null });
  }

  protected goToPage(page: number): void {
    this.navigate({ page: page > 1 ? page : null });
  }

  protected retry(): void {
    this.reload$.next();
  }

  private navigate(queryParams: Params): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }

  private toRow(patient: Patient): PatientRow {
    const age = ageOn(patient.birthDate, this.today);
    return {
      id: patient.id,
      fullName: `${patient.firstName} ${patient.lastName}`,
      document: `${DOCUMENT_TYPE_LABELS[patient.documentType]} ${patient.documentNumber}`,
      age: age === 1 ? '1 año' : `${age} años`,
      phone: patient.phone ?? '—',
      isActive: patient.isActive,
    };
  }
}

function toSearch(params: ParamMap): PatientSearch {
  const page = Number(params.get('page'));
  return {
    term: params.get('term')?.trim() ?? '',
    includeInactive: params.get('inactivos') === '1',
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}
