import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Role } from '../../../../core/auth/auth.models';
import { fakeSession, storeSession } from '../../../../core/auth/auth.testing';
import { ageOn, clinicToday } from '../../../../core/time/clinic-date';
import { provideNoMaterialAnimations } from '../../../../testing/material.testing';
import { Patient } from '../../patient.models';
import { Odontogram, OdontogramEntry } from '../odontogram.models';
import { OdontogramPage } from './odontogram-page';

const adult: Patient = {
  id: 'p-1',
  documentType: 'Cedula',
  documentNumber: '1710034065',
  firstName: 'Ana Lucía',
  lastName: 'Pérez',
  birthDate: '1990-05-20',
  phone: null,
  email: null,
  address: null,
  guardianName: null,
  guardianPhone: null,
  isActive: true,
};

const entry = (overrides: Partial<OdontogramEntry> = {}): OdontogramEntry => ({
  id: crypto.randomUUID(),
  tooth: 16,
  surface: 'Occlusal',
  condition: 'Caries',
  dentistId: 'd-1',
  dentistName: 'Carla Mora',
  recordedAt: '2026-12-01T15:30:00Z',
  ...overrides,
});

const caries = entry();
const restoration = entry({
  condition: 'Restoration',
  dentistName: 'Andrés Vega',
  recordedAt: '2026-12-09T02:15:00Z', // Still December 8 at the clinic.
});
const treated: Odontogram = {
  patientId: 'p-1',
  current: [restoration],
  history: [caries, restoration],
};
const sealant = entry({ condition: 'Sealant', recordedAt: '2026-12-28T15:00:00Z' });
const sealed: Odontogram = {
  patientId: 'p-1',
  current: [sealant],
  history: [caries, restoration, sealant],
};
const empty: Odontogram = { patientId: 'p-1', current: [], history: [] };

describe('OdontogramPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  const open = async (query = '', role: Role = 'Dentist') => {
    sessionStorage.clear();
    storeSession(fakeSession(role));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'pacientes/:id/odontograma', component: OdontogramPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoMaterialAnimations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(`/pacientes/p-1/odontograma${query}`);
  };
  const respond = async (odontogram: Odontogram, patient: Patient = adult) => {
    backend.expectOne('/api/patients/p-1').flush(patient);
    backend.expectOne('/api/patients/p-1/odontogram').flush(odontogram);
    await harness.fixture.whenStable();
  };
  const element = () => harness.fixture.nativeElement as HTMLElement;
  const text = () => element().textContent ?? '';
  const url = () => TestBed.inject(Router).url;
  const teeth = () => element().querySelectorAll('button[data-tooth]').length;
  const click = async (selector: string) => {
    element().querySelector<HTMLElement>(selector)!.click();
    await harness.fixture.whenStable();
  };
  const states = () =>
    Object.fromEntries(
      Array.from(element().querySelectorAll('.states div'), (div) => [
        div.querySelector('dt')!.textContent,
        div.querySelector('.condition')!.textContent,
      ]),
    );

  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await harness.fixture.whenStable();
  };
  const changeButton = (part: string) =>
    element().querySelector<HTMLButtonElement>(`button[aria-label="Cambiar: ${part}"]`);
  const dialog = () => document.querySelector('mat-dialog-container');
  /** Records "Sellante" on the occlusal surface of the chosen tooth, up to the API's answer. */
  const recordSealant = async () => {
    changeButton('Oclusal')!.click();
    await settle();
    Array.from(dialog()!.querySelectorAll('mat-radio-button'))
      .find((radio) => radio.textContent?.trim() === 'Sellante')!
      .querySelector('input')!
      .click();
    await settle();
    dialog()!.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
    backend.expectOne('/api/patients/p-1/odontogram/entries').flush(sealant);
    await settle();
  };

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.inject(MatSnackBar).dismiss();
    backend.verify();
  });

  it('shows a loading bar, then the patient and the chart', async () => {
    await open();
    expect(element().querySelector('mat-progress-bar')).not.toBeNull();

    await respond(treated);

    expect(element().querySelector('mat-progress-bar')).toBeNull();
    expect(element().querySelector('.subtitle')?.textContent).toBe(
      `Ana Lucía Pérez · Cédula 1710034065 · ${ageOn('1990-05-20', clinicToday())} años`,
    );
    expect(teeth()).toBe(32);
    expect(text()).toContain('Elige una pieza del gráfico');
    expect(text()).not.toContain('aún no tiene registros');
  });

  it('shows the surfaces and the history of the chosen tooth, newest first', async () => {
    await open();
    await respond(treated);

    await click('button[data-tooth="16"]');

    expect(url()).toBe('/pacientes/p-1/odontograma?pieza=16');
    expect(element().querySelector('h2')?.textContent?.trim()).toBe('Pieza 16');
    expect(states()).toEqual({
      'Pieza completa': 'Sin registro',
      Vestibular: 'Sin registro',
      Palatina: 'Sin registro',
      Mesial: 'Sin registro',
      Distal: 'Sin registro',
      Oclusal: 'Restauración',
    });
    const history = Array.from(element().querySelectorAll('.history li'), (li) =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(history).toHaveLength(2);
    expect(history[0]).toContain('Oclusal: Restauración');
    expect(history[0]).toContain('8 de diciembre de 2026, 21:15 · Andrés Vega');
    expect(history[1]).toContain('Oclusal: Caries');
    expect(history[1]).toContain('1 de diciembre de 2026, 10:30 · Carla Mora');
  });

  it('clears the selection when the same tooth is clicked again', async () => {
    await open('?pieza=16');
    await respond(treated);
    expect(element().querySelector('.states')).not.toBeNull();

    await click('button[data-tooth="16"]');

    expect(url()).toBe('/pacientes/p-1/odontograma');
    expect(element().querySelector('.states')).toBeNull();
  });

  it.each(['19', '99', 'abc', '016', ''])('ignores the tooth "%s" in the URL', async (tooth) => {
    await open(`?pieza=${tooth}`);
    await respond(treated);

    expect(element().querySelector('[aria-pressed="true"]')).toBeNull();
    expect(text()).toContain('Elige una pieza del gráfico');
  });

  it('says when nothing was recorded, and still shows the chart', async () => {
    await open('?pieza=11');
    await respond(empty);

    expect(text()).toContain('Este paciente aún no tiene registros en su odontograma.');
    expect(text()).toContain('Esta pieza no tiene cambios registrados.');
    expect(teeth()).toBe(32);
  });

  it('starts with the primary teeth for a minor', async () => {
    await open();
    await respond(empty, { ...adult, birthDate: `${Number(clinicToday().slice(0, 4)) - 7}-01-01` });

    expect(teeth()).toBe(52);
  });

  it('starts with the primary teeth when they have records', async () => {
    const primary = entry({ tooth: 55 });
    await open();
    await respond({ patientId: 'p-1', current: [primary], history: [primary] });

    expect(teeth()).toBe(52);
  });

  it('hides the primary teeth, and clears the selection if it was one of them', async () => {
    await open('?pieza=55');
    await respond(empty);
    expect(teeth()).toBe(52);

    await click('mat-checkbox input');

    expect(teeth()).toBe(32);
    expect(url()).toBe('/pacientes/p-1/odontograma');
  });

  it('explains that the patient does not exist', async () => {
    await open();
    // forkJoin cancels the other request when one fails.
    const odontogram = backend.expectOne('/api/patients/p-1/odontogram');
    backend
      .expectOne('/api/patients/p-1')
      .flush({ code: 'NOT-FOUND' }, { status: 404, statusText: 'Not Found' });
    await harness.fixture.whenStable();

    expect(odontogram.cancelled).toBe(true);
    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'El paciente no existe o ya no está disponible.',
    );
    expect(element().querySelector('app-odontogram-chart')).toBeNull();
  });

  it('retries after an error', async () => {
    await open();
    backend.expectOne('/api/patients/p-1').flush(adult);
    backend
      .expectOne('/api/patients/p-1/odontogram')
      .flush({ code: 'INTERNAL' }, { status: 500, statusText: 'Server Error' });
    await harness.fixture.whenStable();

    await click('[role="alert"] button');
    await respond(treated);

    expect(element().querySelector('[role="alert"]')).toBeNull();
    expect(teeth()).toBe(32);
  });

  it('lets a dentist change the whole tooth and each surface', async () => {
    await open('?pieza=16');
    await respond(treated);

    const buttons = Array.from(element().querySelectorAll('.states button'), (button) =>
      button.getAttribute('aria-label'),
    );
    expect(buttons).toEqual(
      ['Pieza completa', 'Vestibular', 'Palatina', 'Mesial', 'Distal', 'Oclusal'].map(
        (part) => `Cambiar: ${part}`,
      ),
    );
  });

  it.each(['Admin', 'Reception'] as const)('does not let %s record changes', async (role) => {
    await open('?pieza=16', role);
    await respond(treated);

    expect(states()['Oclusal']).toBe('Restauración');
    expect(element().querySelector('.states button')).toBeNull();
  });

  it('updates the chart and the history after recording, keeping the tooth and the rows', async () => {
    await open('?pieza=16');
    await respond(treated);
    await click('mat-checkbox input'); // Shows the primary teeth.

    await recordSealant();
    expect(element().querySelector('mat-progress-bar')).toBeNull();
    backend.expectOne('/api/patients/p-1/odontogram').flush(sealed);
    await settle();

    expect(dialog()).toBeNull();
    expect(states()['Oclusal']).toBe('Sellante');
    expect(element().querySelectorAll('.history li')).toHaveLength(3);
    expect(element().querySelector('button[data-tooth="16"]')?.getAttribute('aria-label')).toBe(
      'Pieza 16: oclusal con sellante',
    );
    expect(teeth()).toBe(52);
    expect(url()).toBe('/pacientes/p-1/odontograma?pieza=16');
    expect(document.body.textContent).toContain('Cambio registrado.');
  });

  it('changes nothing when the dialog is dismissed', async () => {
    await open('?pieza=16');
    await respond(treated);
    changeButton('Oclusal')!.click();
    await settle();
    expect(dialog()?.textContent).toContain('Estado actual: Restauración');

    dialog()!.querySelector<HTMLButtonElement>('button[type="button"]')!.click();
    await settle();

    expect(dialog()).toBeNull();
    expect(states()['Oclusal']).toBe('Restauración');
  });

  it('says that the change was saved when the odontogram cannot be updated, and retries', async () => {
    await open('?pieza=16');
    await respond(treated);

    await recordSealant();
    backend
      .expectOne('/api/patients/p-1/odontogram')
      .flush({ code: 'INTERNAL' }, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'El cambio se guardó, pero no se pudo actualizar el odontograma.',
    );
    expect(teeth()).toBe(32);

    await click('[role="alert"] button');
    backend.expectOne('/api/patients/p-1/odontogram').flush(sealed);
    await settle();

    expect(element().querySelector('[role="alert"]')).toBeNull();
    expect(states()['Oclusal']).toBe('Sellante');
  });
});
