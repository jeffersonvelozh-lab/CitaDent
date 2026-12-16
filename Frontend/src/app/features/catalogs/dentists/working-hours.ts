import { AbstractControl, FormArray, ValidatorFn } from '@angular/forms';

import { DayOfWeek, WorkingHours, WorkingHoursRequest } from './dentist.models';

/** The clinic's week, from Monday, with the names the screens show. */
export const WEEK_DAYS: readonly { readonly day: DayOfWeek; readonly label: string }[] = [
  { day: 'Monday', label: 'Lunes' },
  { day: 'Tuesday', label: 'Martes' },
  { day: 'Wednesday', label: 'Miércoles' },
  { day: 'Thursday', label: 'Jueves' },
  { day: 'Friday', label: 'Viernes' },
  { day: 'Saturday', label: 'Sábado' },
  { day: 'Sunday', label: 'Domingo' },
];

/** A block as the editor holds it: `"HH:mm"`, or empty while it is being filled. */
export interface BlockValue {
  readonly start: string;
  readonly end: string;
}

/** The API answers `"08:00:00"`; a time input wants `"08:00"`. */
export function toTimeInput(time: string): string {
  return time.slice(0, 5);
}

/** The blocks of each day, in the order the API gives them (by day, then by start). */
export function blocksByDay(schedule: readonly WorkingHours[]): Record<DayOfWeek, BlockValue[]> {
  const days = Object.fromEntries(WEEK_DAYS.map(({ day }) => [day, [] as BlockValue[]])) as Record<
    DayOfWeek,
    BlockValue[]
  >;
  for (const hours of schedule) {
    days[hours.day].push({ start: toTimeInput(hours.start), end: toTimeInput(hours.end) });
  }
  return days;
}

/** The body of the request: Monday first, and by start time within a day. */
export function toScheduleRequest(
  days: Readonly<Record<DayOfWeek, readonly BlockValue[]>>,
): WorkingHoursRequest[] {
  return WEEK_DAYS.flatMap(({ day }) =>
    [...days[day]]
      .sort((a, b) => a.start.localeCompare(b.start))
      .map((block) => ({ day, start: block.start, end: block.end })),
  );
}

/**
 * A block must end after it starts (`WorkingHours` in the domain). Missing times are left to
 * `Validators.required`. `"HH:mm"` strings compare in time order.
 */
export const endAfterStart: ValidatorFn = (control: AbstractControl) => {
  const { start, end } = control.value as BlockValue;
  return start && end && end <= start ? { endBeforeStart: true } : null;
};

/**
 * The blocks of one day cannot overlap; touching blocks (12:00 end, 12:00 start) are fine, as in
 * `Dentist.SetWeeklySchedule`. Incomplete or reversed blocks are ignored: they have their own error.
 */
export const noOverlap: ValidatorFn = (control: AbstractControl) => {
  const blocks = ((control as FormArray).value as BlockValue[])
    .filter((block) => block.start && block.end && block.start < block.end)
    .sort((a, b) => a.start.localeCompare(b.start));
  for (let i = 1; i < blocks.length; i++) {
    if (blocks[i].start < blocks[i - 1].end) {
      return { overlap: true };
    }
  }
  return null;
};
