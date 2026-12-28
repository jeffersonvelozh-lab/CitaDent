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

/** The clinic day (`yyyy-MM-dd`) of an instant (ISO with offset). */
export function clinicDayOf(instant: string, timeZone = environment.clinicTimeZone): string {
  return clinicToday(new Date(instant), timeZone);
}

/** The Monday (`yyyy-MM-dd`) of the week, Monday to Sunday, that holds a `yyyy-MM-dd` day. */
export function startOfWeek(day: string): string {
  const [year, month, date] = splitDate(day);
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay(); // 0 is Sunday.
  return addDays(day, -((weekday + 6) % 7));
}

/** A `yyyy-MM-dd` day in words, without the year: "lunes, 14 de diciembre". */
export function formatDayShort(day: string): string {
  const [year, month, date] = splitDate(day);
  return new Intl.DateTimeFormat('es-EC', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(Date.UTC(year, month - 1, date)));
}

/**
 * The week that starts on `monday` (`yyyy-MM-dd`) in words: "14 al 20 de diciembre de 2026",
 * naming the month or the year of the Monday too when the week crosses them.
 */
export function formatWeekRange(monday: string): string {
  const sunday = addDays(monday, 6);
  const [startYear, startMonth, startDate] = splitDate(monday);
  const [endYear, endMonth, endDate] = splitDate(sunday);
  const end = `${endDate} de ${monthName(endMonth)} de ${endYear}`;
  if (startYear !== endYear) {
    return `${startDate} de ${monthName(startMonth)} de ${startYear} al ${end}`;
  }
  if (startMonth !== endMonth) {
    return `${startDate} de ${monthName(startMonth)} al ${end}`;
  }
  return `${startDate} al ${end}`;
}

function monthName(month: number): string {
  return new Intl.DateTimeFormat('es-EC', { timeZone: 'UTC', month: 'long' }).format(
    new Date(Date.UTC(2000, month - 1, 1)),
  );
}

/** An instant (ISO with offset) at the clinic, in words: "8 de diciembre de 2026, 21:15". */
export function formatDateTime(instant: string, timeZone = environment.clinicTimeZone): string {
  const [year, month, date] = splitDate(clinicDayOf(instant, timeZone));
  return `${date} de ${monthName(month)} de ${year}, ${clinicTime(instant, timeZone)}`;
}
