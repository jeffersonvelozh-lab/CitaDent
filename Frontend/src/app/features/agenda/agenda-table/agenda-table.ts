import { Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatTableModule } from '@angular/material/table';

import { clinicTime } from '../../../core/time/clinic-date';
import { AgendaItem, APPOINTMENT_STATUS_LABELS } from '../agenda.models';
import { APPOINTMENT_ACTION_LABELS, AppointmentAction } from '../appointment-actions';

/** An action picked on one appointment of the table. */
export interface AgendaActionEvent {
  readonly item: AgendaItem;
  readonly action: AppointmentAction;
}

/**
 * The appointments of one clinic day as a table ordered as given: time at the clinic, patient,
 * procedure, chair, dentist (only if `showDentist`) and state, with the reason of a cancellation.
 * Cancelled appointments and no-shows are muted. With `actionsFor`, each appointment that has
 * actions gets a menu with them; the table only emits the one picked (`act`).
 */
@Component({
  selector: 'app-agenda-table',
  imports: [MatButtonModule, MatMenuModule, MatTableModule],
  templateUrl: './agenda-table.html',
  styleUrl: './agenda-table.scss',
})
export class AgendaTable {
  readonly items = input.required<readonly AgendaItem[]>();
  readonly showDentist = input(true);
  /** Read by screen readers only, for example "Citas del lunes, 14 de diciembre". */
  readonly caption = input.required<string>();
  /** The actions of an appointment now; null for a table without actions. */
  readonly actionsFor = input<((item: AgendaItem) => readonly AppointmentAction[]) | null>(null);
  readonly act = output<AgendaActionEvent>();

  protected readonly actionLabels = APPOINTMENT_ACTION_LABELS;
  protected readonly columns = computed(() => [
    'time',
    'patient',
    'procedure',
    'chair',
    ...(this.showDentist() ? ['dentist'] : []),
    'status',
    ...(this.actionsFor() ? ['actions'] : []),
  ]);
  protected readonly rows = computed(() =>
    this.items().map((item) => ({
      ...item,
      time: `${clinicTime(item.startsAt)}–${clinicTime(item.endsAt)}`,
      statusLabel: APPOINTMENT_STATUS_LABELS[item.status],
      muted: item.status === 'Cancelled' || item.status === 'NoShow',
      hasActions: (this.actionsFor()?.(item).length ?? 0) > 0,
      source: item,
    })),
  );

  /** Worked out when the menu opens, so an appointment that has just started shows its new actions. */
  protected actionsOf(item: AgendaItem): readonly AppointmentAction[] {
    return this.actionsFor()?.(item) ?? [];
  }

  protected pick(item: AgendaItem, action: AppointmentAction): void {
    this.act.emit({ item, action });
  }
}
