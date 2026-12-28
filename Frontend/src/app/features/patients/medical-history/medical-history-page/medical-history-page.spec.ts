import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Role } from '../../../../core/auth/auth.models';
import { fakeSession, storeSession } from '../../../../core/auth/auth.testing';
import { ageOn, clinicToday } from '../../../../core/time/clinic-date';
import { provideNoMaterialAnimations } from '../../../../testing/material.testing';
import { Patient } from '../../patient.models';
import { MedicalHistory } from '../medical-history.models';
import { MedicalHistoryPage } from './medical-history-page';

const patient: Patient = {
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

const empty: MedicalHistory = {
  patientId: 'p-1',
  bloodType: null,
  allergies: null,
  medicalConditions: null,
  currentMedications: null,
  observations: null,
};
const recorded: MedicalHistory = {
  ...empty,
  bloodType: 'ONegative',
  allergies: 'Penicilina',
  currentMedications: 'Losartán',
};

const HISTORY_URL = '/api/patients/p-1/medical-history';

describe('MedicalHistoryPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;
  let page: MedicalHistoryPage;

  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await harness.fixture.whenStable();
  };
  const open = async (role: Role = 'Dentist') => {
    sessionStorage.clear();
    storeSession(fakeSession(role));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'pacientes/:id/historia', component: MedicalHistoryPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoMaterialAnimations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    page = await harness.navigateByUrl('/pacientes/p-1/historia', MedicalHistoryPage);
  };
  const respond = async (history: MedicalHistory) => {
    backend.expectOne('/api/patients/p-1').flush(patient);
    backend.expectOne(HISTORY_URL).flush(history);
    await settle();
  };
  const element = () => harness.fixture.nativeElement as HTMLElement;
  const alert = () => element().querySelector('[role="alert"]')?.textContent?.trim();
  const fields = () =>
    Object.fromEntries(
      Array.from(element().querySelectorAll('.fields div'), (div) => [
        div.querySelector('dt')!.textContent?.replace('⚠', '').trim(),
        div.querySelector('dd')!.textContent,
      ]),
    );
  const click = async (selector: string) => {
    element().querySelector<HTMLElement>(selector)!.click();
    await settle();
  };
  const type = async (label: string, value: string) => {
    const target = Array.from(element().querySelectorAll('mat-form-field'))
      .find((candidate) => candidate.querySelector('mat-label')?.textContent === label)!
      .querySelector('textarea')!;
    target.value = value;
    target.dispatchEvent(new Event('input'));
    await settle();
  };
  const submit = async () => {
    element().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const dialogButton = (label: string) =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button')).find(
      (button) => button.textContent?.trim() === label,
    )!;

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.inject(MatSnackBar).dismiss();
    backend.verify();
  });

  it('shows a loading bar, then the patient and the history', async () => {
    await open();
    expect(element().querySelector('mat-progress-bar')).not.toBeNull();

    await respond(recorded);

    expect(element().querySelector('mat-progress-bar')).toBeNull();
    expect(element().querySelector('.subtitle')?.textContent).toBe(
      `Ana Lucía Pérez · Cédula 1710034065 · ${ageOn('1990-05-20', clinicToday())} años`,
    );
    expect(fields()).toEqual({
      'Tipo de sangre': 'O−',
      Alergias: 'Penicilina',
      'Antecedentes médicos': 'Sin registro',
      'Medicamentos actuales': 'Losartán',
      Observaciones: 'Sin registro',
    });
    expect(element().querySelector('.allergy')?.textContent).toContain('Penicilina');
    expect(element().querySelector('form')).toBeNull();
  });

  it('says when there is no history, without highlighting the allergies', async () => {
    await open();
    await respond(empty);

    expect(element().textContent).toContain('aún no tiene historia clínica registrada');
    expect(new Set(Object.values(fields()))).toEqual(new Set(['Sin registro']));
    expect(element().querySelector('.allergy')).toBeNull();
  });

  it('lets an admin only read', async () => {
    await open('Admin');
    await respond(recorded);

    expect(fields()['Alergias']).toBe('Penicilina');
    expect(element().querySelector('.edit')).toBeNull();
  });

  it('saves the whole history and goes back to reading', async () => {
    await open();
    await respond(recorded);

    await click('.edit');
    expect(document.activeElement?.tagName).toBe('MAT-SELECT');
    await type('Alergias', '  Látex ');
    await type('Medicamentos actuales', '   ');
    await submit();

    const call = backend.expectOne(HISTORY_URL);
    expect(call.request.method).toBe('PUT');
    expect(call.request.body).toEqual({
      bloodType: 'ONegative',
      allergies: 'Látex',
      medicalConditions: null,
      currentMedications: null,
      observations: null,
    });
    call.flush({ ...recorded, allergies: 'Látex', currentMedications: null });
    await settle();

    expect(element().querySelector('form')).toBeNull();
    expect(fields()['Alergias']).toBe('Látex');
    expect(fields()['Medicamentos actuales']).toBe('Sin registro');
    expect(document.body.textContent).toContain('Historia clínica guardada.');
    expect(document.activeElement?.classList).toContain('edit');
    expect(page.hasUnsavedChanges()).toBe(false);
  });

  it('changes the blood type from the list', async () => {
    await open();
    await respond(empty);
    await click('.edit');

    await click('.mat-mdc-select-trigger');
    const options = Array.from(document.querySelectorAll<HTMLElement>('mat-option'));
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      'Sin registro',
      'A+',
      'A−',
      'B+',
      'B−',
      'AB+',
      'AB−',
      'O+',
      'O−',
    ]);
    options[5].click();
    await settle();
    await submit();

    const call = backend.expectOne(HISTORY_URL);
    expect(call.request.body.bloodType).toBe('AbPositive');
    call.flush({ ...empty, bloodType: 'AbPositive' });
    await settle();
    expect(fields()['Tipo de sangre']).toBe('AB+');
  });

  it('does not send a text that is too long', async () => {
    await open();
    await respond(empty);
    await click('.edit');

    await type('Observaciones', 'a'.repeat(1001));
    await submit();

    expect(alert()).toBe('Revisa los campos marcados.');
    expect(element().textContent).toContain('Usa como máximo 1000 caracteres.');
    backend.expectNone(HISTORY_URL);
  });

  it('keeps what was written when saving fails, and sends only once at a time', async () => {
    await open();
    await respond(recorded);
    await click('.edit');
    await type('Alergias', 'Látex');

    await submit();
    await submit();
    backend
      .expectOne(HISTORY_URL)
      .flush({ code: 'INTERNAL' }, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(alert()).toBe('Ocurrió un error en el servidor. Intenta de nuevo.');
    expect(element().querySelector('textarea')?.value).toBe('Látex');
    expect(page.hasUnsavedChanges()).toBe(true);
  });

  it('cancels at once when nothing changed', async () => {
    await open();
    await respond(recorded);
    await click('.edit');
    expect(page.hasUnsavedChanges()).toBe(false);

    await click('.cancel');

    expect(document.querySelector('mat-dialog-container')).toBeNull();
    expect(element().querySelector('form')).toBeNull();
  });

  it('asks before discarding changes, and starts again from the saved history', async () => {
    await open();
    await respond(recorded);
    await click('.edit');
    await type('Alergias', 'Látex');
    expect(page.hasUnsavedChanges()).toBe(true);

    await click('.cancel');
    dialogButton('Seguir editando').click();
    await settle();
    expect(element().querySelector('textarea')?.value).toBe('Látex');

    await click('.cancel');
    dialogButton('Descartar').click();
    await settle();
    expect(fields()['Alergias']).toBe('Penicilina');
    expect(page.hasUnsavedChanges()).toBe(false);

    await click('.edit');
    expect(element().querySelector('textarea')?.value).toBe('Penicilina');
  });

  it('explains a loading error and retries', async () => {
    await open();
    const history = backend.expectOne(HISTORY_URL);
    backend
      .expectOne('/api/patients/p-1')
      .flush({ code: 'NOT-FOUND' }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(history.cancelled).toBe(true);
    expect(alert()).toContain('El paciente no existe o ya no está disponible.');
    expect(element().querySelector('.edit')).toBeNull();

    await click('[role="alert"] button');
    await respond(recorded);

    expect(alert()).toBeUndefined();
    expect(fields()['Alergias']).toBe('Penicilina');
  });
});
