export type AppointmentStatus = 'Scheduled' | 'Completed' | 'Cancelled' | 'NoShow';

export const APPOINTMENT_STATUS_LABELS: Readonly<Record<AppointmentStatus, string>> = {
  Scheduled: 'Agendada',
  Completed: 'Completada',
  Cancelled: 'Cancelada',
  NoShow: 'Inasistencia',
};

/** `Appointment.CancelReasonMaxLength` in the domain. */
export const CANCEL_REASON_MAX_LENGTH = 200;

/**
 * One appointment of `GET /api/appointments`: the slot in UTC, half-open `[startsAt, endsAt)`, with
 * the current names of the patient, dentist, chair and procedure.
 */
export interface AgendaItem {
  readonly id: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly status: AppointmentStatus;
  readonly cancelReason: string | null;
  readonly patientId: string;
  readonly patientName: string;
  readonly dentistId: string;
  readonly dentistName: string;
  readonly chairId: string;
  readonly chairName: string;
  readonly procedureId: string;
  readonly procedureName: string;
}

/** A free chair of an `AvailableSlot`. */
export interface AvailableChair {
  readonly id: string;
  readonly name: string;
}

/**
 * A free start of `GET /api/appointments/availability`: the slot in UTC, half-open
 * `[startsAt, endsAt)`, with the chairs that are free for all of it.
 */
export interface AvailableSlot {
  readonly startsAt: string;
  readonly endsAt: string;
  readonly freeChairs: readonly AvailableChair[];
}

/** Body of `POST /api/appointments`. The end comes from the procedure (RN-01). */
export interface ScheduleAppointmentRequest {
  readonly patientId: string;
  readonly dentistId: string;
  readonly chairId: string;
  readonly procedureId: string;
  /** An instant with its offset, as the availability gave it. */
  readonly startsAt: string;
}

/** An appointment as `POST /api/appointments` and `GET /api/appointments/{id}` return it. */
export interface Appointment {
  readonly id: string;
  readonly patientId: string;
  readonly dentistId: string;
  readonly chairId: string;
  readonly procedureId: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly status: AppointmentStatus;
  readonly cancelReason: string | null;
  readonly createdByUserId: string;
}
