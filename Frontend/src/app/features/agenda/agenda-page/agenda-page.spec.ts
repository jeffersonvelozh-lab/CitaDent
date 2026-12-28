import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Role } from '../../../core/auth/auth.models';
import { fakeSession, storeSession } from '../../../core/auth/auth.testing';
import { addDays, clinicToday, startOfWeek } from '../../../core/time/clinic-date';
import { provideNoMaterialAnimations } from '../../../testing/material.testing';
import { Dentist } from '../../catalogs/dentists/dentist.models';
import { AgendaItem } from '../agenda.models';
import { AgendaPage, NOT_STARTED_MESSAGE } from './agenda-page';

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

@Component({ template: 'Notas del paciente' })
class NotesStub {}

describe('AgendaPage', () => {
  const today = clinicToday();
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  const open = async (role: Role, url = '/agenda', userId = 'u-staff') => {
    sessionStorage.clear();
    storeSession(fakeSession(role, { userId }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'agenda', component: AgendaPage },
          { path: 'pacientes/:id/notas', component: NotesStub },
        ]),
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

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.inject(MatSnackBar).dismiss();
    backend.verify();
  });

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
      'Acciones',
    ]);
    // The appointment has already started: Reception can mark a no-show from its menu.
    expect(rows()).toEqual([
      ['08:00–08:45', 'Ana Pérez', 'Limpieza', 'Sillón 1', 'Valeria Ruiz', 'Agendada', '⋮'],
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
    // A past day: the page drops `fecha` when the day is today, so a future one fails on that date.
    input.value = '2025-01-06';
    input.dispatchEvent(new Event('change'));
    await settle();

    expect(url()).toBe('/agenda?fecha=2025-01-06');
    expect(agendaRequest().request.params.get('to')).toBe('2025-01-06');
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

  describe('actions on an appointment', () => {
    const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
    const upcoming = item({ id: 'a-1', startsAt: hoursFromNow(2), endsAt: hoursFromNow(3) });
    const started = item({ id: 'a-2', startsAt: hoursFromNow(-1), endsAt: hoursFromNow(-0.5) });

    const menuButtons = () =>
      Array.from(element().querySelectorAll<HTMLButtonElement>('td.actions button'));
    const openMenu = async (index = 0) => {
      menuButtons()[index].click();
      await settle();
    };
    const menuItems = () =>
      Array.from(document.querySelectorAll<HTMLButtonElement>('[mat-menu-item]'), (b) =>
        b.textContent?.trim(),
      );
    const pickMenuItem = async (label: string) => {
      Array.from(document.querySelectorAll<HTMLButtonElement>('[mat-menu-item]'))
        .find((b) => b.textContent?.trim() === label)!
        .click();
      await settle();
    };
    const dialogButton = (label: string) =>
      Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button')).find(
        (b) => b.textContent?.trim() === label,
      )!;
    const snackBar = () =>
      document.querySelector('mat-snack-bar-container')?.textContent?.replace('Cerrar', '').trim();
    const confirmIn = async (label: string) => {
      dialogButton(label).click();
      await settle();
    };

    it('lets Reception cancel an upcoming appointment with a reason', async () => {
      await open('Reception');
      await respond([upcoming, item({ id: 'a-3', status: 'Cancelled', cancelReason: 'Viaje' })]);

      expect(menuButtons()).toHaveLength(1);
      await openMenu();
      expect(menuItems()).toEqual(['Cancelar cita']);
      await pickMenuItem('Cancelar cita');

      const reason = document.querySelector<HTMLTextAreaElement>('mat-dialog-container textarea')!;
      reason.value = 'El paciente viaja';
      reason.dispatchEvent(new Event('input'));
      document.querySelector('mat-dialog-container form')!.dispatchEvent(new Event('submit'));
      await settle();
      const call = backend.expectOne('/api/appointments/a-1/cancel');
      expect(call.request.body).toEqual({ reason: 'El paciente viaja' });
      call.flush({ ...upcoming, status: 'Cancelled' });
      await settle();

      expect(snackBar()).toBe('Cita cancelada.');
      await respond([]);
    });

    it('lets Admin complete a started appointment after confirming', async () => {
      await open('Admin');
      await respond([started]);

      await openMenu();
      expect(menuItems()).toEqual(['Marcar como completada', 'Marcar inasistencia']);
      await pickMenuItem('Marcar como completada');
      expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
        'La cita de Ana Pérez quedará como completada.',
      );
      await confirmIn('Marcar como completada');

      backend.expectOne('/api/appointments/a-2/complete').flush({ ...started });
      await settle();
      expect(snackBar()).toBe('Cita completada.');
      await respond([]);
    });

    it('does nothing when the confirmation is dismissed', async () => {
      await open('Reception');
      await respond([started]);

      await openMenu();
      await pickMenuItem('Marcar inasistencia');
      await confirmIn('Cancelar');

      backend.expectNone('/api/appointments/a-2/no-show');
      backend.expectNone('/api/appointments');
    });

    it('marks a no-show and reloads', async () => {
      await open('Reception');
      await respond([started]);

      await openMenu();
      expect(menuItems()).toEqual(['Marcar inasistencia']);
      await pickMenuItem('Marcar inasistencia');
      await confirmIn('Marcar inasistencia');

      backend.expectOne('/api/appointments/a-2/no-show').flush({ ...started });
      await settle();
      expect(snackBar()).toBe('Inasistencia registrada.');
      await respond([]);
    });

    it.each([
      ['RN-07', 409, 'Solo se puede cambiar el estado de una cita agendada.'],
      ['VALIDATION', 400, NOT_STARTED_MESSAGE],
    ])('explains %s and reloads the agenda', async (code, status, message) => {
      await open('Reception');
      await respond([started]);

      await openMenu();
      await pickMenuItem('Marcar inasistencia');
      await confirmIn('Marcar inasistencia');
      backend
        .expectOne('/api/appointments/a-2/no-show')
        .flush({ code }, { status, statusText: 'Error' });
      await settle();

      expect(snackBar()).toBe(message);
      await respond([{ ...started, status: 'NoShow' }]);
      expect(menuButtons()).toHaveLength(0);
    });

    it('lets a dentist only complete their own started appointment', async () => {
      await open('Dentist', '/agenda', 'u-2');
      await respond([
        { ...started, dentistId: 'd-2' },
        { ...upcoming, dentistId: 'd-2' },
      ]);

      expect(menuButtons()).toHaveLength(1);
      await openMenu();
      expect(menuItems()).toEqual(['Marcar como completada']);
    });

    describe('the note of a visit', () => {
      const own = { ...started, dentistId: 'd-2' };
      const completed: AgendaItem = { ...own, status: 'Completed' };
      const snackBarAction = async () => {
        document.querySelector<HTMLButtonElement>('mat-snack-bar-container button')!.click();
        await settle();
      };
      const saveNote = async () => {
        const text = document.querySelector<HTMLTextAreaElement>('mat-dialog-container textarea')!;
        text.value = 'Sin novedades.';
        text.dispatchEvent(new Event('input'));
        document.querySelector('mat-dialog-container form')!.dispatchEvent(new Event('submit'));
        await settle();
        const call = backend.expectOne('/api/patients/p-1/clinical-notes');
        expect(call.request.body).toEqual({ text: 'Sin novedades.', appointmentId: 'a-2' });
        call.flush({});
        await settle();
      };

      it('is written by the dentist from the menu, and the message leads to the notes', async () => {
        await open('Dentist', '/agenda', 'u-2');
        await respond([completed]);

        await openMenu();
        expect(menuItems()).toEqual(['Escribir nota']);
        await pickMenuItem('Escribir nota');
        await saveNote();
        expect(snackBar()).toContain('Nota guardada.');
        backend.expectNone((r) => r.url === '/api/appointments');

        await snackBarAction();
        expect(url()).toBe('/pacientes/p-1/notas');
      });

      it('is offered to the dentist right after completing the appointment', async () => {
        await open('Dentist', '/agenda', 'u-2');
        await respond([own]);
        await openMenu();
        await pickMenuItem('Marcar como completada');
        await confirmIn('Marcar como completada');
        backend.expectOne('/api/appointments/a-2/complete').flush(completed);
        await settle();
        await respond([completed]);

        expect(snackBar()).toContain('Cita completada.');
        expect(snackBar()).toContain('Escribir nota');
        await snackBarAction();
        await saveNote();
        expect(snackBar()).toContain('Nota guardada.');
      });

      it('says nothing when the dialog is dismissed', async () => {
        await open('Dentist', '/agenda', 'u-2');
        await respond([completed]);
        await openMenu();
        await pickMenuItem('Escribir nota');

        await confirmIn('Volver');

        expect(document.querySelector('mat-dialog-container')).toBeNull();
        expect(snackBar()).toBeUndefined();
      });

      it('takes the offer away when leaving the agenda', async () => {
        await open('Dentist', '/agenda', 'u-2');
        await respond([completed]);
        await openMenu();
        await pickMenuItem('Escribir nota');
        await saveNote();

        await harness.navigateByUrl('/pacientes/p-9/notas');
        await settle();

        expect(snackBar()).toBeUndefined();
      });
    });
  });

  describe("'Agendar cita'", () => {
    const scheduleLink = () =>
      Array.from(element().querySelectorAll<HTMLAnchorElement>('a')).find(
        (a) => a.textContent?.trim() === 'Agendar cita',
      );

    it('starts from the future day and the dentist on screen', async () => {
      const future = addDays(today, 3);
      await open('Reception', `/agenda?fecha=${future}&odontologo=d-2`);
      await respond([]);

      expect(scheduleLink()?.getAttribute('href')).toBe(
        `/agenda/nueva?fecha=${future}&odontologo=d-2`,
      );
    });

    it('leaves a past day out', async () => {
      await open('Admin', `/agenda?fecha=${addDays(today, -3)}`);
      await respond([]);

      expect(scheduleLink()?.getAttribute('href')).toBe('/agenda/nueva');
    });

    it('is not offered to a dentist', async () => {
      await open('Dentist', '/agenda', 'u-1');
      await respond([]);

      expect(scheduleLink()).toBeUndefined();
    });
  });

  describe('week view', () => {
    const weekDays = () =>
      Array.from(element().querySelectorAll('section.week-day'), (section) => ({
        title: section.querySelector('h3 a')?.textContent?.trim(),
        times: Array.from(section.querySelectorAll('.time'), (cell) => cell.textContent?.trim()),
        empty: section.querySelector('.empty-day')?.textContent?.trim(),
      }));
    const link = (label: string) =>
      Array.from(element().querySelectorAll<HTMLAnchorElement>('.week-day-title a')).find(
        (a) => a.textContent?.trim() === label,
      )!;

    it('shows the week from Monday to Sunday, by clinic day', async () => {
      await open('Reception', '/agenda?vista=semana&fecha=2026-12-16');

      const request = agendaRequest();
      expect(request.request.params.get('from')).toBe('2026-12-14');
      expect(request.request.params.get('to')).toBe('2026-12-20');
      request.flush([
        item({ id: 'a-1' }),
        // 03:00 UTC on 17 December is 22:00 on 16 December at the clinic.
        item({ id: 'a-2', startsAt: '2026-12-17T03:00:00Z', endsAt: '2026-12-17T03:30:00Z' }),
        item({ id: 'a-3', startsAt: '2026-12-20T14:00:00Z', endsAt: '2026-12-20T14:30:00Z' }),
      ]);
      await harness.fixture.whenStable();

      expect(element().querySelector('.day-title')?.textContent?.trim()).toBe(
        'Semana del 14 al 20 de diciembre de 2026',
      );
      expect(weekDays()).toEqual([
        { title: 'lunes, 14 de diciembre', times: [], empty: 'Sin citas' },
        { title: 'martes, 15 de diciembre', times: [], empty: 'Sin citas' },
        {
          title: 'miércoles, 16 de diciembre',
          times: ['08:00–08:45', '22:00–22:30'],
          empty: undefined,
        },
        { title: 'jueves, 17 de diciembre', times: [], empty: 'Sin citas' },
        { title: 'viernes, 18 de diciembre', times: [], empty: 'Sin citas' },
        { title: 'sábado, 19 de diciembre', times: [], empty: 'Sin citas' },
        { title: 'domingo, 20 de diciembre', times: ['09:00–09:30'], empty: undefined },
      ]);
      expect(headers()).toContain('Odontólogo');
      expect(element().querySelector('.empty')).toBeNull();
    });

    it('moves a week at a time and keeps the view in the URL', async () => {
      // Past weeks: the page drops `fecha` when the day is today, so none of them may ever be today.
      await open('Reception', '/agenda?vista=semana&fecha=2025-06-11');
      await respond([]);

      button('Siguiente ›').click();
      await settle();
      expect(url()).toBe('/agenda?vista=semana&fecha=2025-06-18');
      expect(agendaRequest().request.params.get('from')).toBe('2025-06-16');

      button('‹ Anterior').click();
      await settle();
      expect(url()).toBe('/agenda?vista=semana&fecha=2025-06-11');
      await respond([]);

      button('‹ Anterior').click();
      await settle();
      expect(url()).toBe('/agenda?vista=semana&fecha=2025-06-04');
      const request = agendaRequest();
      expect(request.request.params.get('from')).toBe('2025-06-02');
      expect(request.request.params.get('to')).toBe('2025-06-08');
    });

    it("disables 'Hoy' while the week on screen holds today", async () => {
      const otherDayThisWeek = addDays(startOfWeek(today), today === startOfWeek(today) ? 1 : 0);
      await open('Reception', `/agenda?vista=semana&fecha=${otherDayThisWeek}`);
      const request = agendaRequest();
      expect(request.request.params.get('from')).toBe(startOfWeek(today));
      request.flush([]);
      await harness.fixture.whenStable();
      expect(button('Hoy').disabled).toBe(true);
      const todayBadges = element().querySelectorAll('.week-day-title .today');
      expect(todayBadges).toHaveLength(1);

      button('Siguiente ›').click();
      await settle();
      await respond([]);
      expect(button('Hoy').disabled).toBe(false);

      button('Hoy').click();
      await settle();
      expect(url()).toBe('/agenda?vista=semana');
      expect(agendaRequest().request.params.get('from')).toBe(startOfWeek(today));
    });

    it('switches between day and week keeping the day', async () => {
      await open('Reception', '/agenda?fecha=2026-12-16');
      await respond([]);

      button('Semana').click();
      await settle();
      expect(url()).toBe('/agenda?fecha=2026-12-16&vista=semana');
      expect(agendaRequest().request.params.get('to')).toBe('2026-12-20');

      button('Día').click();
      await settle();
      expect(url()).toBe('/agenda?fecha=2026-12-16');
      expect(agendaRequest().request.params.get('to')).toBe('2026-12-16');
    });

    it('opens the day view from a day of the week', async () => {
      await open('Reception', '/agenda?vista=semana&fecha=2026-12-16&odontologo=d-2');
      await respond([]);

      link('martes, 15 de diciembre').click();
      await settle();

      expect(url()).toBe('/agenda?fecha=2026-12-15&odontologo=d-2');
      expect(agendaRequest().request.params.get('from')).toBe('2026-12-15');
    });

    it('shows a dentist only their own week, without the dentist column', async () => {
      await open('Dentist', '/agenda?vista=semana', 'u-2');

      const request = agendaRequest();
      expect(request.request.params.get('dentistId')).toBe('d-2');
      expect(request.request.params.get('from')).toBe(startOfWeek(today));
      request.flush([
        item({ startsAt: `${today}T08:00:00-05:00`, endsAt: `${today}T08:30:00-05:00` }),
      ]);
      await harness.fixture.whenStable();

      expect(headers()).not.toContain('Odontólogo');
      expect(rows()).toHaveLength(1);
    });
  });
  describe('status for screen readers', () => {
    const status = () =>
      element().querySelector('[aria-live="polite"].visually-hidden')?.textContent?.trim();

    it('says how many appointments the day has once it loads', async () => {
      await open('Reception', '/agenda?fecha=2026-12-16');
      expect(status()).toBe('');

      await respond([item(), item({ id: 'a-2' })]);

      expect(status()).toBe('miércoles, 16 de diciembre de 2026: 2 citas.');
    });

    it('says when the day has none', async () => {
      await open('Reception', '/agenda?fecha=2026-12-16');

      await respond([]);

      expect(status()).toBe('miércoles, 16 de diciembre de 2026: sin citas.');
    });

    it('counts the appointments of the week', async () => {
      await open('Reception', '/agenda?vista=semana&fecha=2026-12-16');

      await respond([item()]);

      expect(status()).toBe('Semana del 14 al 20 de diciembre de 2026: 1 cita.');
    });

    it('stays quiet after a load error, which has its own alert', async () => {
      await open('Reception', '/agenda?fecha=2026-12-16');

      agendaRequest().flush(null, { status: 500, statusText: 'Error' });
      await harness.fixture.whenStable();

      expect(status()).toBe('');
    });
  });
});
