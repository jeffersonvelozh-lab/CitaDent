import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { provideNoMaterialAnimations } from '../../../../testing/material.testing';
import { Dentist } from '../dentist.models';
import { DentistSchedulePage } from './dentist-schedule-page';

@Component({ template: 'list' })
class ListStub {}

const valeria: Dentist = {
  id: 'd-1',
  userId: 'u-1',
  firstName: 'Valeria',
  lastName: 'Ruiz',
  specialty: null,
  licenseNumber: 'MSP-123',
  isActive: true,
  weeklySchedule: [
    { day: 'Monday', start: '08:00:00', end: '12:00:00' },
    { day: 'Monday', start: '14:00:00', end: '18:00:00' },
    { day: 'Wednesday', start: '09:00:00', end: '12:00:00' },
  ],
};

describe('DentistSchedulePage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  const open = async (dentist: Dentist = valeria) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'catalogos/odontologos', component: ListStub },
          { path: 'catalogos/odontologos/:id/horario', component: DentistSchedulePage },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoMaterialAnimations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(`/catalogos/odontologos/${dentist.id}/horario`);
    backend.expectOne(`/api/dentists/${dentist.id}`).flush(dentist);
    await harness.fixture.whenStable();
  };

  const element = () => harness.fixture.nativeElement as HTMLElement;
  const day = (name: string) =>
    element().querySelector<HTMLElement>(`fieldset[data-day="${name}"]`)!;
  const times = (name: string) =>
    Array.from(day(name).querySelectorAll<HTMLInputElement>('input[type="time"]'), (i) => i.value);
  const setTime = async (name: string, index: number, value: string) => {
    const input = day(name).querySelectorAll<HTMLInputElement>('input[type="time"]')[index];
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    await harness.fixture.whenStable();
  };
  const dayButton = (name: string, label: string) =>
    Array.from(day(name).querySelectorAll<HTMLButtonElement>('button')).filter(
      (b) => b.textContent?.trim() === label,
    );
  const click = async (button: HTMLButtonElement) => {
    button.click();
    await harness.fixture.whenStable();
  };
  const submit = async () => {
    element().querySelector('form')!.dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
  };
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await harness.fixture.whenStable();
  };
  const errorsOf = (name: string) =>
    Array.from(day(name).querySelectorAll('.error'), (e) => e.textContent?.trim());

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    backend.verify();
  });

  it('shows the blocks of each day, from Monday to Sunday', async () => {
    await open();

    expect(element().querySelector('.subtitle')?.textContent?.trim()).toBe('Valeria Ruiz');
    expect(Array.from(element().querySelectorAll('legend'), (l) => l.textContent?.trim())).toEqual([
      'Lunes',
      'Martes',
      'Miércoles',
      'Jueves',
      'Viernes',
      'Sábado',
      'Domingo',
    ]);
    expect(times('Monday')).toEqual(['08:00', '12:00', '14:00', '18:00']);
    expect(times('Wednesday')).toEqual(['09:00', '12:00']);
    expect(day('Tuesday').textContent).toContain('No atiende.');
    expect(element().textContent).toContain('no mueve ni cancela las citas ya agendadas');
  });

  it('adds and removes blocks, and saves the whole schedule', async () => {
    await open();

    await click(dayButton('Friday', 'Agregar bloque')[0]);
    await setTime('Friday', 0, '08:00');
    await setTime('Friday', 1, '13:00');
    await click(dayButton('Monday', 'Quitar')[1]);
    await submit();

    const request = backend.expectOne('/api/dentists/d-1/schedule');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual([
      { day: 'Monday', start: '08:00', end: '12:00' },
      { day: 'Wednesday', start: '09:00', end: '12:00' },
      { day: 'Friday', start: '08:00', end: '13:00' },
    ]);
    request.flush(valeria);
    await settle();

    expect(TestBed.inject(Router).url).toBe('/catalogos/odontologos');
    expect(document.querySelector('mat-snack-bar-container')?.textContent).toContain(
      'Horario guardado.',
    );
  });

  it('accepts blocks that touch', async () => {
    await open();

    await setTime('Monday', 2, '12:00');
    await submit();

    const request = backend.expectOne('/api/dentists/d-1/schedule');
    expect(request.request.body).toContainEqual({ day: 'Monday', start: '12:00', end: '18:00' });
    request.flush(valeria);
    await settle();
  });

  it('does not save an incomplete block', async () => {
    await open();

    await click(dayButton('Tuesday', 'Agregar bloque')[0]);
    await submit();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'Revisa los bloques marcados.',
    );
    expect(errorsOf('Tuesday')).toEqual(['Indica la hora de inicio y la de fin.']);
    backend.expectNone('/api/dentists/d-1/schedule');
  });

  it('does not save a block that ends before it starts', async () => {
    await open();

    await setTime('Wednesday', 1, '08:30');
    await submit();

    expect(errorsOf('Wednesday')).toEqual(['La hora de fin debe ser posterior a la de inicio.']);
    backend.expectNone('/api/dentists/d-1/schedule');
  });

  it('does not save blocks that overlap on the same day', async () => {
    await open();

    await setTime('Monday', 2, '11:00');
    await submit();

    expect(errorsOf('Monday')).toEqual(['Hay bloques que se cruzan este día.']);
    expect(errorsOf('Wednesday')).toEqual([]);
    backend.expectNone('/api/dentists/d-1/schedule');
  });

  it('asks before leaving the dentist without a schedule', async () => {
    await open({
      ...valeria,
      weeklySchedule: [{ day: 'Monday', start: '08:00:00', end: '12:00:00' }],
    });

    await click(dayButton('Monday', 'Quitar')[0]);
    await submit();
    await settle();
    expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
      '«Valeria Ruiz» quedará sin horario y no se le podrán agendar citas.',
    );
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'))
      .find((b) => b.textContent?.trim() === 'Guardar sin horario')!
      .click();
    await settle();

    const request = backend.expectOne('/api/dentists/d-1/schedule');
    expect(request.request.body).toEqual([]);
    request.flush({ ...valeria, weeklySchedule: [] });
    await settle();
  });

  it('does not save an empty schedule when the confirmation is cancelled', async () => {
    await open({ ...valeria, weeklySchedule: [] });

    await submit();
    await settle();
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'))
      .find((b) => b.textContent?.trim() === 'Cancelar')!
      .click();
    await settle();

    backend.expectNone('/api/dentists/d-1/schedule');
  });

  it('shows an API error in Spanish and stays on the page', async () => {
    await open();

    await submit();
    backend
      .expectOne('/api/dentists/d-1/schedule')
      .flush({ code: 'VALIDATION' }, { status: 400, statusText: 'Bad Request' });
    await settle();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'Algunos datos no son válidos. Revisa el formulario.',
    );
    expect(TestBed.inject(Router).url).toBe('/catalogos/odontologos/d-1/horario');
  });

  it('explains a dentist that does not exist', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'catalogos/odontologos/:id/horario', component: DentistSchedulePage },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoMaterialAnimations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create('/catalogos/odontologos/d-9/horario');

    backend
      .expectOne('/api/dentists/d-9')
      .flush({ code: 'NOT-FOUND' }, { status: 404, statusText: 'Not Found' });
    await harness.fixture.whenStable();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'El odontólogo no existe o ya no está disponible.',
    );
    expect(element().querySelector('form')).toBeNull();
  });
  it('counts adding or removing a block as a change, and has none once saved', async () => {
    await open();
    const page = harness.routeDebugElement!.componentInstance as DentistSchedulePage;
    expect(page.hasUnsavedChanges()).toBe(false);

    await click(dayButton('Monday', 'Quitar')[1]);
    expect(page.hasUnsavedChanges()).toBe(true);

    await submit();
    backend.expectOne('/api/dentists/d-1/schedule').flush(valeria);
    await settle();

    expect(page.hasUnsavedChanges()).toBe(false);
  });
  describe('errors for screen readers', () => {
    const inputs = (name: string) =>
      Array.from(day(name).querySelectorAll<HTMLInputElement>('input[type="time"]'));
    const describedBy = (input: HTMLInputElement) =>
      (input.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent?.trim())
        .filter(Boolean);

    it('marks both fields of a block that ends before it starts and links them to the message', async () => {
      await open();

      await setTime('Wednesday', 1, '08:30');

      const [start, end] = inputs('Wednesday');
      expect(start.getAttribute('aria-invalid')).toBe('true');
      expect(end.getAttribute('aria-invalid')).toBe('true');
      expect(describedBy(start)).toEqual(['La hora de fin debe ser posterior a la de inicio.']);
      expect(describedBy(end)).toEqual(['La hora de fin debe ser posterior a la de inicio.']);
      expect(
        day('Wednesday').querySelector('.error')!.closest('[aria-live="polite"]'),
      ).not.toBeNull();
    });

    it('marks every field of a day with overlapping blocks and links them to the message', async () => {
      await open();

      await click(dayButton('Monday', 'Agregar bloque')[0]);
      await setTime('Monday', 4, '11:00');
      await setTime('Monday', 5, '15:00');

      for (const input of inputs('Monday')) {
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(describedBy(input)).toContain('Hay bloques que se cruzan este día.');
      }
      expect(inputs('Wednesday')[0].getAttribute('aria-invalid')).toBe('false');
    });

    it('moves the focus to the first field with an error when saving is rejected', async () => {
      await open();
      await click(dayButton('Tuesday', 'Agregar bloque')[0]);

      await submit();

      expect(document.activeElement).toBe(inputs('Tuesday')[0]);
      backend.expectNone('/api/dentists/d-1/schedule');
    });
  });
});
