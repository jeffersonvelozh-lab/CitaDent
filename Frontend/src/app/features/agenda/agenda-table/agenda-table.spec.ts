import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AgendaItem } from '../agenda.models';
import { AgendaTable } from './agenda-table';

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

  const render = async (items: AgendaItem[], showDentist?: boolean) => {
    fixture = TestBed.createComponent(AgendaTable);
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
});
