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
