import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { fakeSession, storeSession } from '../../../core/auth/auth.testing';
import { addDays, clinicToday } from '../../../core/time/clinic-date';
import { provideNoMaterialAnimations } from '../../../testing/material.testing';
import { Dentist } from '../../catalogs/dentists/dentist.models';
import { Procedure } from '../../catalogs/procedures/procedure.models';
import { Patient } from '../../patients/patient.models';
import { AvailableSlot } from '../agenda.models';
import { PATIENT_SEARCH_DEBOUNCE_MS, ScheduleAppointmentPage } from './schedule-appointment-page';

@Component({ template: '<h1>Agenda</h1>' })
class AgendaStub {}

const dentists: Dentist[] = [
  {
    id: 'd-1',
    userId: 'u-1',
    firstName: 'Valeria',
    lastName: 'Ruiz',
    specialty: null,
    licenseNumber: 'MSP-1',
    isActive: true,
    weeklySchedule: [],
  },
  {
    id: 'd-2',
    userId: 'u-2',
    firstName: 'Andrés',
    lastName: 'Mora',
    specialty: null,
    licenseNumber: 'MSP-2',
    isActive: true,
    weeklySchedule: [],
  },
];
const procedures: Procedure[] = [
  {
    id: 'pr-1',
    name: 'Limpieza',
    description: null,
    durationMinutes: 45,
    basePrice: 25,
    isActive: true,
  },
];
const patient: Patient = {
  id: 'p-1',
  documentType: 'Cedula',
  documentNumber: '1710034065',
  firstName: 'Ana',
  lastName: 'Pérez',
  birthDate: '1990-05-10',
  phone: null,
  email: null,
  address: null,
  guardianName: null,
  guardianPhone: null,
  isActive: true,
};

describe('ScheduleAppointmentPage', () => {
  const today = clinicToday();
  const day = addDays(today, 7);
  const slot = (start: string, end: string, chairs = ['c-1', 'c-2']): AvailableSlot => ({
    startsAt: `${day}T${start}:00-05:00`,
    endsAt: `${day}T${end}:00-05:00`,
    freeChairs: chairs.map((id) => ({ id, name: `Sillón ${id.slice(2)}` })),
  });
  const slots = [slot('08:00', '08:45'), slot('08:15', '09:00', ['c-2'])];

  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  const open = async (url = `/agenda/nueva?fecha=${day}&odontologo=d-1`) => {
    sessionStorage.clear();
    storeSession(fakeSession('Reception'));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'agenda/nueva', component: ScheduleAppointmentPage },
          { path: 'agenda', component: AgendaStub },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoMaterialAnimations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
    backend.expectOne((r) => r.url === '/api/dentists').flush(dentists);
    backend.expectOne((r) => r.url === '/api/procedures').flush(procedures);
    await settle();
  };

  const element = () => harness.fixture.nativeElement as HTMLElement;
  const settle = async (ms = 0) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    await harness.fixture.whenStable();
  };
  const url = () => TestBed.inject(Router).url;
  const availabilityRequest = () =>
    backend.expectOne((r) => r.url === '/api/appointments/availability');
  const answerAvailability = async (answer: AvailableSlot[]) => {
    availabilityRequest().flush(answer);
    await settle();
  };
  const field = (label: string) =>
    Array.from(element().querySelectorAll<HTMLElement>('mat-form-field')).find(
      (f) => f.querySelector('mat-label')?.textContent?.trim() === label,
    )!;
  const select = async (label: string, option: string) => {
    field(label).querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
    await settle();
    Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
      .find((o) => o.textContent?.trim().startsWith(option))!
      .click();
    await settle();
  };
  const button = (label: string) =>
    Array.from(element().querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === label,
    )!;
  const slotButtons = () =>
    Array.from(element().querySelectorAll<HTMLButtonElement>('button.slot'));
  const alert = () => element().querySelector('[role="alert"]')?.textContent?.trim();

  const pickPatient = async () => {
    const input = field('Buscar por nombre o documento').querySelector('input')!;
    input.focus();
    input.dispatchEvent(new Event('focusin'));
    input.value = 'ana';
    input.dispatchEvent(new Event('input'));
    await settle(PATIENT_SEARCH_DEBOUNCE_MS + 50);
    const search = backend.expectOne((r) => r.url === '/api/patients');
    expect(search.request.params.get('term')).toBe('ana');
    expect(search.request.params.has('includeInactive')).toBe(false);
    search.flush({ items: [patient], page: 1, pageSize: 10, totalCount: 1 });
    await settle();
    Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
      .find((o) => o.textContent?.includes('Ana Pérez'))!
      .click();
    await settle();
  };

  /** Patient, dentist d-1 (from the URL), procedure and the free times of `day`. */
  const fillUpToSlots = async (answer = slots) => {
    await open();
    await pickPatient();
    await select('Procedimiento', 'Limpieza');
    await answerAvailability(answer);
  };

  afterEach(() => backend.verify());

  it('starts from the day and the dentist of the URL', async () => {
    await open();

    expect(field('Día').querySelector('input')!.value).toBe(day);
    expect(field('Odontólogo').textContent).toContain('Valeria Ruiz');
    // Without a procedure there is nothing to look for yet.
    backend.expectNone('/api/appointments/availability');
    expect(element().textContent).toContain('Elige el odontólogo, el procedimiento y el día');
  });

  it('starts today when the day of the URL is past or not valid', async () => {
    await open(`/agenda/nueva?fecha=${addDays(today, -1)}`);
    expect(field('Día').querySelector('input')!.value).toBe(today);
  });

  it('asks for the free times once dentist, procedure and day are chosen, and again on change', async () => {
    await open();
    await select('Procedimiento', 'Limpieza');

    const request = availabilityRequest();
    expect(request.request.params.get('dentistId')).toBe('d-1');
    expect(request.request.params.get('procedureId')).toBe('pr-1');
    expect(request.request.params.get('day')).toBe(day);
    request.flush(slots);
    await settle();
    expect(slotButtons().map((b) => b.textContent?.trim())).toEqual(['08:00–08:45', '08:15–09:00']);

    await select('Odontólogo', 'Andrés Mora');
    expect(availabilityRequest().request.params.get('dentistId')).toBe('d-2');
  });

  it('says when the day has no free times and moves to the next day', async () => {
    await open();
    await select('Procedimiento', 'Limpieza');
    await answerAvailability([]);

    expect(element().textContent).toContain('No hay horarios libres este día.');
    button('Día siguiente ›').click();
    await settle();

    expect(availabilityRequest().request.params.get('day')).toBe(addDays(day, 1));
  });

  it('picks the first free chair of the chosen time and lets it change', async () => {
    await fillUpToSlots();

    slotButtons()[0].click();
    await settle();
    expect(slotButtons()[0].getAttribute('aria-pressed')).toBe('true');
    expect(field('Sillón').textContent).toContain('Sillón 1');

    await select('Sillón', 'Sillón 2');
    expect(element().querySelector('.summary')?.textContent).toContain('Sillón 2');

    // The second time has only one free chair.
    slotButtons()[1].click();
    await settle();
    expect(field('Sillón').textContent).toContain('Sillón 2');
  });

  it('books the appointment and goes back to the agenda of that day and dentist', async () => {
    await fillUpToSlots();
    slotButtons()[0].click();
    await settle();

    const summary = element().querySelector('.summary')?.textContent?.replace(/\s+/g, ' ');
    expect(summary).toContain('Ana Pérez');
    expect(summary).toContain('Valeria Ruiz');
    expect(summary).toContain('Limpieza');
    expect(summary).toContain('08:00–08:45');

    button('Agendar').click();
    await settle();
    const post = backend.expectOne((r) => r.method === 'POST' && r.url === '/api/appointments');
    expect(post.request.body).toEqual({
      patientId: 'p-1',
      dentistId: 'd-1',
      chairId: 'c-1',
      procedureId: 'pr-1',
      startsAt: `${day}T08:00:00-05:00`,
    });
    post.flush({ id: 'a-1' }, { status: 201, statusText: 'Created' });
    await settle();

    expect(url()).toBe(`/agenda?fecha=${day}&odontologo=d-1`);
    expect(document.querySelector('mat-snack-bar-container')?.textContent).toContain(
      'Cita agendada.',
    );
  });

  it.each([
    ['RN-02', 409, 'El odontólogo ya tiene una cita en ese horario.'],
    ['RN-03', 409, 'No hay sillón libre'],
    ['RN-06', 422, 'No se puede agendar una cita en el pasado.'],
  ])(
    'explains %s, drops the chosen time and reloads the free times',
    async (code, status, message) => {
      await fillUpToSlots();
      slotButtons()[0].click();
      await settle();

      button('Agendar').click();
      await settle();
      backend
        .expectOne((r) => r.method === 'POST' && r.url === '/api/appointments')
        .flush({ code }, { status, statusText: 'Error' });
      await settle();

      expect(alert()).toContain(message);
      expect(alert()).toContain('la disponibilidad se actualizó');
      await answerAvailability([slots[1]]);
      expect(slotButtons().map((b) => b.textContent?.trim())).toEqual(['08:15–09:00']);
      expect(element().querySelector('.summary')).toBeNull();
      expect(url()).toMatch(/^\/agenda\/nueva/);
    },
  );

  it('explains a failure to load the free times and retries', async () => {
    await open();
    await select('Procedimiento', 'Limpieza');

    availabilityRequest().flush(null, { status: 0, statusText: 'Unknown Error' });
    await settle();
    expect(alert()).toContain('No se pudo conectar con el servidor.');

    button('Reintentar').click();
    await settle();
    await answerAvailability(slots);
    expect(slotButtons()).toHaveLength(2);
  });

  it('does not book while something is missing', async () => {
    await open();
    await select('Procedimiento', 'Limpieza');
    await answerAvailability(slots);

    button('Agendar').click();
    await settle();
    expect(alert()).toBe('Revisa los campos marcados.');
    expect(element().textContent).toContain('Elige un paciente de la lista.');

    await pickPatient();
    button('Agendar').click();
    await settle();
    expect(alert()).toBe('Elige un horario libre.');
    backend.expectNone((r) => r.method === 'POST');
  });
  it('has unsaved changes only after the user fills something, and none once booked', async () => {
    await open();
    const page = harness.routeDebugElement!.componentInstance as ScheduleAppointmentPage;
    expect(page.hasUnsavedChanges()).toBe(false);

    await pickPatient();
    await select('Procedimiento', 'Limpieza');
    await answerAvailability(slots);
    slotButtons()[0].click();
    await settle();
    expect(page.hasUnsavedChanges()).toBe(true);

    button('Agendar').click();
    await settle();
    backend
      .expectOne((r) => r.method === 'POST' && r.url === '/api/appointments')
      .flush({ id: 'a-1' }, { status: 201, statusText: 'Created' });
    await settle();

    expect(page.hasUnsavedChanges()).toBe(false);
  });
  describe('patient search', () => {
    const patientInput = () => field('Buscar por nombre o documento').querySelector('input')!;
    const search = async (term: string) => {
      const input = patientInput();
      input.focus();
      input.dispatchEvent(new Event('focusin'));
      input.value = term;
      input.dispatchEvent(new Event('input'));
      await settle(PATIENT_SEARCH_DEBOUNCE_MS + 50);
      return backend.expectOne((r) => r.url === '/api/patients');
    };
    const hint = () =>
      field('Buscar por nombre o documento').querySelector('mat-hint')?.textContent?.trim();
    const options = () =>
      Array.from(document.querySelectorAll<HTMLElement>('mat-option'), (o) => ({
        text: o.textContent?.trim(),
        disabled: o.getAttribute('aria-disabled') === 'true',
      }));

    it('says when nobody matches', async () => {
      await open();

      (await search('zzz')).flush({ items: [], page: 1, pageSize: 10, totalCount: 0 });
      await settle();

      expect(options()).toEqual([
        { text: 'No hay pacientes activos que coincidan.', disabled: true },
      ]);
    });

    it('says when the search fails, and searching the same term again retries it', async () => {
      await open();

      (await search('ana')).flush(null, { status: 0, statusText: 'Network error' });
      await settle();
      expect(hint()).toContain('No se pudo buscar pacientes.');
      expect(options()).toEqual([]);

      // The same term (spaces are trimmed) is searched again.
      (await search('ana ')).flush({ items: [patient], page: 1, pageSize: 10, totalCount: 1 });
      await settle();
      expect(hint()).toBe('Escribe al menos 2 letras y elige un paciente de la lista.');
      expect(options().map((o) => o.text)).toEqual([expect.stringContaining('Ana Pérez')]);
    });
  });

  it('moves the focus to the first field with an error when booking is rejected', async () => {
    await open();

    button('Agendar').click();
    await settle();

    expect(document.activeElement).toBe(
      field('Buscar por nombre o documento').querySelector('input'),
    );
  });
});
