import { environment } from '../../../environments/environment';

/** Today in the clinic's time zone as `yyyy-MM-dd`, whatever the computer's zone is. */
export function clinicToday(now: Date = new Date(), timeZone = environment.clinicTimeZone): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/**
 * Age in whole years on `today` (both `yyyy-MM-dd`), as the backend works it out: someone born
 * on 29 February has their birthday on 28 February in non-leap years.
 */
export function ageOn(birthDate: string, today: string): number {
  const [birthYear, birthMonth, birthDay] = splitDate(birthDate);
  const [year, month, day] = splitDate(today);
  const birthdayThisYear = Math.min(birthDay, daysInMonth(year, birthMonth));
  const age = year - birthYear;
  return month < birthMonth || (month === birthMonth && day < birthdayThisYear) ? age - 1 : age;
}

function splitDate(value: string): [number, number, number] {
  const [year, month, day] = value.split('-').map(Number);
  return [year, month, day];
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Hour and minute of an instant (ISO with offset) at the clinic, as `"08:30"`. */
export function clinicTime(instant: string, timeZone = environment.clinicTimeZone): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(instant));
}

/** True for a real calendar day written as `yyyy-MM-dd` (not `2026-02-30`). */
export function isClinicDay(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = splitDate(value);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** The day `days` after (or before, if negative) a `yyyy-MM-dd` day. */
export function addDays(day: string, days: number): string {
  const [year, month, date] = splitDate(day);
  return new Date(Date.UTC(year, month - 1, date + days)).toISOString().slice(0, 10);
}

/** A `yyyy-MM-dd` day in words: "miércoles, 16 de diciembre de 2026". */
export function formatDayLong(day: string): string {
  const [year, month, date] = splitDate(day);
  return new Intl.DateTimeFormat('es-EC', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, date)));
}
