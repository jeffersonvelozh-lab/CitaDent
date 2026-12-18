import { Component, DestroyRef, ElementRef, inject, Injector, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { filter, finalize, Observable, of } from 'rxjs';

import { toErrorMessage } from '../../../../core/errors/api-error';
import { focusFirstInvalid } from '../../../../core/forms/focus-first-invalid';
import { confirmAction } from '../../../../shared/confirm-dialog/confirm-dialog';
import { HasUnsavedChanges } from '../../../../shared/unsaved-changes/unsaved-changes.guard';
import { DayOfWeek, Dentist, dentistFullName, WorkingHoursRequest } from '../dentist.models';
import { DentistsApi } from '../dentists-api';
import {
  BlockValue,
  blocksByDay,
  endAfterStart,
  noOverlap,
  toScheduleRequest,
  WEEK_DAYS,
} from '../working-hours';

const SNACK_BAR_MS = 4000;
const LIST_URL = '/catalogos/odontologos';

type BlockGroup = FormGroup<{ start: FormControl<string>; end: FormControl<string> }>;
type ScheduleForm = FormGroup<Record<DayOfWeek, FormArray<BlockGroup>>>;

const blockErrorId = (day: DayOfWeek, index: number) => `schedule-${day}-${index}-error`;
const overlapErrorId = (day: DayOfWeek) => `schedule-${day}-overlap-error`;

function blockGroup(value: BlockValue = { start: '', end: '' }): BlockGroup {
  return new FormGroup(
    {
      start: new FormControl(value.start, { nonNullable: true, validators: Validators.required }),
      end: new FormControl(value.end, { nonNullable: true, validators: Validators.required }),
    },
    { validators: endAfterStart },
  );
}

/**
 * A time field shows an error, and gets `aria-invalid`, when its own value is missing or when
 * the error belongs to its block (end before start) or to its day (overlapping blocks): the
 * messages under them are about both fields.
 */
const blockFieldMatcher: ErrorStateMatcher = {
  isErrorState: (control) => {
    const block = control?.parent;
    const day = block?.parent;
    return (
      (!!control?.invalid && control.touched) ||
      (!!block?.hasError('endBeforeStart') && block.touched) ||
      (!!day?.hasError('overlap') && day.touched)
    );
  },
};

/**
 * Edits a dentist's weekly schedule (`/catalogos/odontologos/:id/horario`): blocks per day in the
 * clinic's local time, saved at once because the API replaces the whole schedule.
 */
@Component({
  selector: 'app-dentist-schedule-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
  ],
  templateUrl: './dentist-schedule-page.html',
  styleUrl: './dentist-schedule-page.scss',
})
export class DentistSchedulePage implements HasUnsavedChanges {
  private readonly api = inject(DentistsApi);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly dentistId = inject(ActivatedRoute).snapshot.paramMap.get('id')!;

  protected readonly listUrl = LIST_URL;
  protected readonly fieldMatcher = blockFieldMatcher;
  protected readonly editUrl = `${LIST_URL}/${this.dentistId}`;
  protected readonly form: ScheduleForm = new FormGroup(
    Object.fromEntries(
      WEEK_DAYS.map(({ day }) => [day, new FormArray<BlockGroup>([], { validators: noOverlap })]),
    ) as Record<DayOfWeek, FormArray<BlockGroup>>,
  );
  protected readonly days = WEEK_DAYS.map((weekDay) => ({
    ...weekDay,
    blocks: this.form.controls[weekDay.day],
  }));

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly dentist = signal<Dentist | null>(null);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  constructor() {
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

  protected addBlock(day: DayOfWeek): void {
    this.form.controls[day].push(blockGroup());
    this.form.markAsDirty();
  }

  protected removeBlock(day: DayOfWeek, index: number): void {
    this.form.controls[day].removeAt(index);
    this.form.markAsDirty();
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  protected submit(): void {
    const dentist = this.dentist();
    if (this.saving() || dentist === null) {
      return;
    }
    this.errorMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Revisa los bloques marcados.');
      focusFirstInvalid(this.host, this.injector);
      return;
    }

    const hours = toScheduleRequest(this.form.getRawValue());
    const confirmed$: Observable<boolean> =
      hours.length > 0
        ? of(true)
        : confirmAction(this.dialog, {
            title: 'Guardar sin horario',
            message: `«${dentistFullName(dentist)}» quedará sin horario y no se le podrán agendar citas. ¿Guardar de todos modos?`,
            confirmText: 'Guardar sin horario',
          });
    confirmed$
      .pipe(filter(Boolean), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.save(dentist.id, hours));
  }

  protected blockError(block: BlockGroup): string | null {
    const { start, end } = block.controls;
    if (
      (start.touched && start.hasError('required')) ||
      (end.touched && end.hasError('required'))
    ) {
      return 'Indica la hora de inicio y la de fin.';
    }
    if ((start.touched || end.touched) && block.hasError('endBeforeStart')) {
      return 'La hora de fin debe ser posterior a la de inicio.';
    }
    return null;
  }

  protected overlaps(blocks: FormArray<BlockGroup>): boolean {
    return blocks.touched && blocks.hasError('overlap');
  }

  /** Links both time fields of a block to the messages shown under the block and the day. */
  protected describedBy(day: DayOfWeek, index: number, blocks: FormArray<BlockGroup>): string {
    const ids: string[] = [];
    if (this.blockError(blocks.at(index)) !== null) {
      ids.push(blockErrorId(day, index));
    }
    if (this.overlaps(blocks)) {
      ids.push(overlapErrorId(day));
    }
    return ids.join(' ');
  }

  protected readonly blockErrorId = blockErrorId;
  protected readonly overlapErrorId = overlapErrorId;

  private fill(dentist: Dentist): void {
    this.dentist.set(dentist);
    const days = blocksByDay(dentist.weeklySchedule);
    for (const { day } of WEEK_DAYS) {
      const blocks = this.form.controls[day];
      blocks.clear();
      days[day].forEach((value) => blocks.push(blockGroup(value)));
    }
  }

  private save(id: string, hours: WorkingHoursRequest[]): void {
    this.saving.set(true);
    this.api
      .setSchedule(id, hours)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.form.markAsPristine();
          this.snackBar.open('Horario guardado.', 'Cerrar', { duration: SNACK_BAR_MS });
          void this.router.navigateByUrl(LIST_URL);
        },
        error: (error: unknown) => this.errorMessage.set(toErrorMessage(error, 'dentist')),
      });
  }
}
