export type AppointmentStatus = 'Scheduled' | 'Completed' | 'Cancelled' | 'NoShow';

export const APPOINTMENT_STATUS_LABELS: Readonly<Record<AppointmentStatus, string>> = {
  Scheduled: 'Agendada',
  Completed: 'Completada',
  Cancelled: 'Cancelada',
  NoShow: 'Inasistencia',
};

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
