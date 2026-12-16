import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Role } from '../../../core/auth/auth.models';
import { fakeSession, storeSession } from '../../../core/auth/auth.testing';
import { addDays, clinicToday } from '../../../core/time/clinic-date';
import { provideNoMaterialAnimations } from '../../../testing/material.testing';
import { Dentist } from '../../catalogs/dentists/dentist.models';
import { AgendaItem } from '../agenda.models';
import { AgendaPage } from './agenda-page';

const dentist = (overrides: Partial<Dentist>): Dentist => ({
  id: 'd-1',
  userId: 'u-1',
  firstName: 'Valeria',
  lastName: 'Ruiz',
  specialty: null,
  licenseNumber: 'MSP-1',
  isActive: true,
  weeklySchedule: [],
  ...overrides,
});
const dentists = [
  dentist({}),
  dentist({ id: 'd-2', userId: 'u-2', firstName: 'Andrés', lastName: 'Mora' }),
];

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

describe('AgendaPage', () => {
  const today = clinicToday();
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  const open = async (role: Role, url = '/agenda', userId = 'u-staff') => {
    sessionStorage.clear();
    storeSession(fakeSession(role, { userId }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'agenda', component: AgendaPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoMaterialAnimations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
    backend.expectOne((r) => r.url === '/api/dentists').flush(dentists);
    await harness.fixture.whenStable();
  };

  const element = () => harness.fixture.nativeElement as HTMLElement;
  const agendaRequest = () => backend.expectOne((r) => r.url === '/api/appointments');
  const respond = async (items: AgendaItem[]) => {
    agendaRequest().flush(items);
    await harness.fixture.whenStable();
  };
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await harness.fixture.whenStable();
  };
  const button = (label: string) =>
    Array.from(element().querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === label,
    )!;
  const headers = () =>
    Array.from(element().querySelectorAll('th'), (th) => th.textContent?.trim());
  const rows = () =>
    Array.from(element().querySelectorAll('tr[mat-row]'), (row) =>
      Array.from(row.querySelectorAll('td'), (cell) =>
        cell.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    );
  const url = () => TestBed.inject(Router).url;

  afterEach(() => backend.verify());

  it("shows today's agenda of every dentist by default", async () => {
    await open('Reception');

    const request = agendaRequest();
    expect(request.request.params.get('from')).toBe(today);
    expect(request.request.params.get('to')).toBe(today);
    expect(request.request.params.has('dentistId')).toBe(false);
    request.flush([item()]);
    await harness.fixture.whenStable();

    expect(element().querySelector('.day-title')?.textContent).toContain('Hoy');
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

  it('shows every state, with the reason of a cancelled appointment', async () => {
    await open('Admin', '/agenda?fecha=2026-12-16');

    await respond([
      item({ id: 'a-1', status: 'Completed' }),
      item({
        id: 'a-2',
        startsAt: '2026-12-16T14:00:00Z',
        endsAt: '2026-12-16T14:30:00Z',
        status: 'Cancelled',
        cancelReason: 'Viaje',
      }),
      item({
        id: 'a-3',
        startsAt: '2026-12-16T19:30:00Z',
        endsAt: '2026-12-16T20:00:00Z',
        status: 'NoShow',
      }),
    ]);

    const states = Array.from(element().querySelectorAll('tr[mat-row]'), (row) => [
      row.querySelector('.time')?.textContent?.trim(),
      row.querySelector('.status')?.textContent?.trim(),
      row.querySelector('.reason')?.textContent?.trim(),
    ]);
    expect(states).toEqual([
      ['08:00–08:45', 'Completada', undefined],
      ['09:00–09:30', 'Cancelada', 'Motivo: Viaje'],
      ['14:30–15:00', 'Inasistencia', undefined],
    ]);
    expect(element().querySelectorAll('tr.muted')).toHaveLength(2);
    expect(element().querySelector('.day-title')?.textContent).toContain(
      'miércoles, 16 de diciembre de 2026',
    );
  });

  it('moves between days and keeps the day in the URL', async () => {
    await open('Reception');
    await respond([]);
    expect(element().textContent).toContain('No hay citas este día.');
    expect(button('Hoy').disabled).toBe(true);

    button('‹ Anterior').click();
    await settle();
    const yesterday = addDays(today, -1);
    expect(url()).toBe(`/agenda?fecha=${yesterday}`);
    expect(agendaRequest().request.params.get('from')).toBe(yesterday);

    button('Siguiente ›').click();
    await settle();
    expect(url()).toBe('/agenda');
    await respond([]);

    button('Siguiente ›').click();
    await settle();
    expect(url()).toBe(`/agenda?fecha=${addDays(today, 1)}`);
    await respond([]);

    button('Hoy').click();
    await settle();
    expect(url()).toBe('/agenda');
    await respond([]);
  });

  it('goes to the day picked in the date field', async () => {
    await open('Reception');
    await respond([]);

    const input = element().querySelector<HTMLInputElement>('input[type="date"]')!;
    expect(input.value).toBe(today);
    input.value = '2027-01-04';
    input.dispatchEvent(new Event('change'));
    await settle();

    expect(url()).toBe('/agenda?fecha=2027-01-04');
    expect(agendaRequest().request.params.get('to')).toBe('2027-01-04');
  });

  it('falls back to today when the day in the URL is not valid', async () => {
    await open('Reception', '/agenda?fecha=2026-02-30');

    expect(agendaRequest().request.params.get('from')).toBe(today);
  });

  it("shows one dentist's agenda without the dentist column", async () => {
    await open('Reception', '/agenda?fecha=2026-12-16&odontologo=d-2');

    expect(agendaRequest().request.params.get('dentistId')).toBe('d-2');
    // The request above was consumed by expectOne; answer the next one after reloading.
    button('Actualizar').click();
    await settle();
    await respond([item({ dentistId: 'd-2', dentistName: 'Andrés Mora' })]);

    expect(headers()).not.toContain('Odontólogo');
    expect(element().querySelector('mat-select')?.textContent).toContain('Andrés Mora');
  });

  it('picks a dentist from the list', async () => {
    await open('Reception');
    await respond([]);

    element().querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
    await settle();
    Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
      .find((option) => option.textContent?.trim() === 'Valeria Ruiz')!
      .click();
    await settle();

    expect(url()).toBe('/agenda?odontologo=d-1');
    expect(agendaRequest().request.params.get('dentistId')).toBe('d-1');
  });

  it('shows a dentist only their own agenda', async () => {
    await open('Dentist', '/agenda?odontologo=d-1', 'u-2');

    expect(agendaRequest().request.params.get('dentistId')).toBe('d-2');
    expect(element().querySelector('mat-select')).toBeNull();
  });

  it('explains when the dentist has no active record', async () => {
    await open('Dentist', '/agenda', 'u-unknown');

    backend.expectNone('/api/appointments');
    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'No se encontró tu ficha de odontólogo activa.',
    );
  });

  it('explains a load error and retries', async () => {
    await open('Reception');

    agendaRequest().flush(null, { status: 0, statusText: 'Unknown Error' });
    await harness.fixture.whenStable();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'No se pudo conectar con el servidor.',
    );

    button('Reintentar').click();
    await settle();
    await respond([item()]);
    expect(rows()).toHaveLength(1);
  });
});
