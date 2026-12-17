import { Role } from '../../core/auth/auth.models';
import { AgendaItem } from './agenda.models';

/** What can be done to a scheduled appointment from the agenda. */
export type AppointmentAction = 'cancel' | 'complete' | 'noShow';

export const APPOINTMENT_ACTION_LABELS: Readonly<Record<AppointmentAction, string>> = {
  cancel: 'Cancelar cita',
  complete: 'Marcar como completada',
  noShow: 'Marcar inasistencia',
};

/** Who is looking at the agenda: their role and, for a dentist, their own dentist record. */
export interface AgendaViewer {
  readonly role: Role;
  readonly dentistId: string | null;
}

/**
 * The actions the API would accept now, as `POST /api/appointments/{id}/...` defines them: only
 * a scheduled appointment changes state (RN-07); Admin and Reception cancel before it starts and
 * mark a no-show from its start; Admin and the assigned dentist complete it from its start (RN-09).
 */
export function availableActions(
  item: Pick<AgendaItem, 'status' | 'startsAt' | 'dentistId'>,
  viewer: AgendaViewer,
  now: Date,
): AppointmentAction[] {
  if (item.status !== 'Scheduled') {
    return [];
  }
  const started = now.getTime() >= new Date(item.startsAt).getTime();
  const staff = viewer.role === 'Admin' || viewer.role === 'Reception';
  const canComplete =
    viewer.role === 'Admin' ||
    (viewer.role === 'Dentist' && viewer.dentistId !== null && viewer.dentistId === item.dentistId);

  if (!started) {
    return staff ? ['cancel'] : [];
  }
  const actions: AppointmentAction[] = [];
  if (canComplete) {
    actions.push('complete');
  }
  if (staff) {
    actions.push('noShow');
  }
  return actions;
}
