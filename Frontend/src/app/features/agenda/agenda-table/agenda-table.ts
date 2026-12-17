import { Component, computed, input } from '@angular/core';
import { MatTableModule } from '@angular/material/table';

import { clinicTime } from '../../../core/time/clinic-date';
import { AgendaItem, APPOINTMENT_STATUS_LABELS } from '../agenda.models';

/**
 * The appointments of one clinic day as a table ordered as given: time at the clinic, patient,
 * procedure, chair, dentist (only if `showDentist`) and state, with the reason of a cancellation.
 * Cancelled appointments and no-shows are muted.
 */
@Component({
  selector: 'app-agenda-table',
  imports: [MatTableModule],
  templateUrl: './agenda-table.html',
  styleUrl: './agenda-table.scss',
})
export class AgendaTable {
  readonly items = input.required<readonly AgendaItem[]>();
  readonly showDentist = input(true);
  /** Read by screen readers only, for example "Citas del lunes, 14 de diciembre". */
  readonly caption = input.required<string>();

  protected readonly columns = computed(() =>
    this.showDentist()
      ? ['time', 'patient', 'procedure', 'chair', 'dentist', 'status']
      : ['time', 'patient', 'procedure', 'chair', 'status'],
  );
  protected readonly rows = computed(() =>
    this.items().map((item) => ({
      ...item,
      time: `${clinicTime(item.startsAt)}–${clinicTime(item.endsAt)}`,
      statusLabel: APPOINTMENT_STATUS_LABELS[item.status],
      muted: item.status === 'Cancelled' || item.status === 'NoShow',
    })),
  );
}
