export type DayOfWeek =
  'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';

/** One block of a dentist's weekly schedule, in the clinic's local time (`"08:00:00"`). */
export interface WorkingHours {
  readonly day: DayOfWeek;
  readonly start: string;
  readonly end: string;
}

/** One block of `PUT /api/dentists/{id}/schedule`, with times as `"08:00"`. */
export type WorkingHoursRequest = WorkingHours;

/** A dentist as the API returns it (without their email: that belongs to the user account). */
export interface Dentist {
  readonly id: string;
  readonly userId: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly specialty: string | null;
  readonly licenseNumber: string;
  readonly isActive: boolean;
  readonly weeklySchedule: readonly WorkingHours[];
}

/** Body of `PUT /api/dentists/{id}`: it replaces all the professional data. */
export interface UpdateDentistRequest {
  readonly firstName: string;
  readonly lastName: string;
  readonly licenseNumber: string;
  readonly specialty: string | null;
}

/** Body of `POST /api/dentists`: the dentist and the account they will sign in with. */
export interface RegisterDentistRequest extends UpdateDentistRequest {
  readonly email: string;
  readonly password: string;
}

/** The limits of `Dentist` and `User` in the domain, and the password of `RegisterDentistHandler`. */
export const DENTIST_LIMITS = {
  name: 80,
  specialty: 80,
  licenseNumber: 30,
  email: 150,
  passwordMin: 12,
} as const;

export interface DentistFormValue {
  readonly email: string;
  readonly password: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly licenseNumber: string;
  readonly specialty: string;
}

export function toUpdateDentistRequest(value: DentistFormValue): UpdateDentistRequest {
  return {
    firstName: value.firstName.trim(),
    lastName: value.lastName.trim(),
    licenseNumber: value.licenseNumber.trim(),
    specialty: value.specialty.trim() || null,
  };
}

/** The password is sent as typed: spaces are part of it. */
export function toRegisterDentistRequest(value: DentistFormValue): RegisterDentistRequest {
  return {
    ...toUpdateDentistRequest(value),
    email: value.email.trim().toLowerCase(),
    password: value.password,
  };
}

export function dentistFullName(dentist: Pick<Dentist, 'firstName' | 'lastName'>): string {
  return `${dentist.firstName} ${dentist.lastName}`;
}

/** "Sin horario", "1 día" or "N días": how many days of the week the dentist works. */
export function scheduleSummary(schedule: readonly WorkingHours[]): string {
  const days = new Set(schedule.map((hours) => hours.day)).size;
  if (days === 0) {
    return 'Sin horario';
  }
  return days === 1 ? '1 día' : `${days} días`;
}
