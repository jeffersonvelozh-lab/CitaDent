import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AgendaItem } from '../agenda.models';
import { AppointmentAction } from '../appointment-actions';
import { AgendaActionEvent, AgendaTable } from './agenda-table';

const item = (overrides: Partial<AgendaItem> = {}): AgendaItem => ({
  id: 'a-1',
  startsAt: '2026-12-16T13:00:00Z',
  endsAt: '2026-12-16T13:45:00Z',
  status: 'Scheduled',
  cancelReason: null,
  patientId: 'p-1',
  patientName: 'Ana Pérez',
  dentistId: 'd-1',
  dentistName: 'Valeria Ruiz',
  chairId: 'c-1',
  chairName: 'Sillón 1',
  procedureId: 'pr-1',
  procedureName: 'Limpieza',
  ...overrides,
});

describe('AgendaTable', () => {
  let fixture: ComponentFixture<AgendaTable>;

  const render = async (
    items: AgendaItem[],
    showDentist?: boolean,
    actionsFor?: (item: AgendaItem) => AppointmentAction[],
  ) => {
    fixture = TestBed.createComponent(AgendaTable);
    if (actionsFor) {
      fixture.componentRef.setInput('actionsFor', actionsFor);
    }
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('caption', 'Citas del miércoles, 16 de diciembre');
    if (showDentist !== undefined) {
      fixture.componentRef.setInput('showDentist', showDentist);
    }
    await fixture.whenStable();
  };
  const element = () => fixture.nativeElement as HTMLElement;
  const headers = () =>
    Array.from(element().querySelectorAll('th'), (th) => th.textContent?.trim());
  const rows = () =>
    Array.from(element().querySelectorAll('tr[mat-row]'), (row) =>
      Array.from(row.querySelectorAll('td'), (cell) =>
        cell.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    );

  it('shows each appointment at clinic time, with the dentist by default', async () => {
    await render([item()]);

    expect(element().querySelector('caption')?.textContent?.trim()).toBe(
      'Citas del miércoles, 16 de diciembre',
    );
    expect(headers()).toEqual([
      'Hora',
      'Paciente',
      'Procedimiento',
      'Sillón',
      'Odontólogo',
      'Estado',
    ]);
    expect(rows()).toEqual([
      ['08:00–08:45', 'Ana Pérez', 'Limpieza', 'Sillón 1', 'Valeria Ruiz', 'Agendada'],
    ]);
  });

  it('leaves the dentist out when asked', async () => {
    await render([item()], false);

    expect(headers()).not.toContain('Odontólogo');
    expect(rows()).toEqual([['08:00–08:45', 'Ana Pérez', 'Limpieza', 'Sillón 1', 'Agendada']]);
  });

  it('mutes cancelled appointments and no-shows and shows the reason of a cancellation', async () => {
    await render([
      item({ id: 'a-1', status: 'Completed' }),
      item({ id: 'a-2', status: 'Cancelled', cancelReason: 'Viaje' }),
      item({ id: 'a-3', status: 'NoShow' }),
    ]);

    const states = Array.from(element().querySelectorAll('tr[mat-row]'), (row) => [
      row.querySelector('.status')?.textContent?.trim(),
      row.querySelector('.reason')?.textContent?.trim(),
      row.classList.contains('muted'),
    ]);
    expect(states).toEqual([
      ['Completada', undefined, false],
      ['Cancelada', 'Motivo: Viaje', true],
      ['Inasistencia', undefined, true],
    ]);
  });

  it('has no actions column without actionsFor', async () => {
    await render([item()]);

    expect(element().querySelector('td.actions')).toBeNull();
  });

  it('offers a menu with the actions of each appointment and emits the one picked', async () => {
    const picked: AgendaActionEvent[] = [];
    await render(
      [
        item({ id: 'a-1' }),
        item({ id: 'a-2', startsAt: '2026-12-16T14:00:00Z', status: 'Cancelled' }),
      ],
      true,
      (row) => (row.status === 'Scheduled' ? ['complete', 'noShow'] : []),
    );
    fixture.componentInstance.act.subscribe((event) => picked.push(event));

    const menuButtons = element().querySelectorAll<HTMLButtonElement>('td.actions button');
    expect(menuButtons).toHaveLength(1);
    expect(menuButtons[0].getAttribute('aria-label')).toBe(
      'Acciones de la cita de Ana Pérez, 08:00–08:45',
    );

    menuButtons[0].click();
    await fixture.whenStable();
    const options = Array.from(document.querySelectorAll<HTMLButtonElement>('[mat-menu-item]'));
    expect(options.map((o) => o.textContent?.trim())).toEqual([
      'Marcar como completada',
      'Marcar inasistencia',
    ]);
    options[1].click();

    expect(picked).toEqual([{ item: item({ id: 'a-1' }), action: 'noShow' }]);
  });
});
