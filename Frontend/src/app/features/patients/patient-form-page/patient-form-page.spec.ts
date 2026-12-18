import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { clinicToday } from '../../../core/time/clinic-date';
import { provideNoMaterialAnimations } from '../../../testing/material.testing';
import { Patient } from '../patient.models';
import { PatientFormPage } from './patient-form-page';

@Component({ template: 'list' })
class ListStub {}

const existing: Patient = {
  id: 'p-1',
  documentType: 'Cedula',
  documentNumber: '1710034065',
  firstName: 'Ana',
  lastName: 'Pérez',
  birthDate: '1990-05-20',
  phone: '0991234567',
  email: null,
  address: null,
  guardianName: null,
  guardianPhone: null,
  isActive: true,
};

/** A birth date that makes someone `years` old today in the clinic. */
const bornYearsAgo = (years: number) => {
  const [year, month, day] = clinicToday().split('-');
  return `${Number(year) - years}-${month}-${day === '29' && month === '02' ? '28' : day}`;
};

describe('PatientFormPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  const open = async (url: string) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'pacientes', component: ListStub },
          { path: 'pacientes/nuevo', component: PatientFormPage },
          { path: 'pacientes/:id', component: PatientFormPage },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoMaterialAnimations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
  };

  const element = () => harness.fixture.nativeElement as HTMLElement;
  const field = (name: string) =>
    element().querySelector<HTMLInputElement>(`[formcontrolname="${name}"]`)!;
  const type = async (name: string, value: string) => {
    const input = field(name);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    await harness.fixture.whenStable();
  };
  const fillAdult = async () => {
    await type('documentNumber', '1710034065');
    await type('firstName', ' Ana ');
    await type('lastName', 'Pérez');
    await type('birthDate', '1990-05-20');
  };
  const submit = async () => {
    element().querySelector('form')!.dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
  };
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await harness.fixture.whenStable();
  };
  const alertText = () => element().querySelector('[role="alert"]')?.textContent?.trim();
  const errorsOf = (name: string) =>
    field(name).closest('mat-form-field')?.querySelector('mat-error')?.textContent?.trim();
  const button = (label: string) =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === label,
    )!;

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    backend.verify();
  });

  describe('new patient', () => {
    it('does not send an incomplete form and says what is missing', async () => {
      await open('/pacientes/nuevo');

      await submit();

      expect(alertText()).toBe('Revisa los campos marcados.');
      expect(errorsOf('documentNumber')).toBe('Ingresa el número de documento.');
      expect(errorsOf('firstName')).toBe('Ingresa los nombres.');
      expect(errorsOf('birthDate')).toBe('Ingresa la fecha de nacimiento.');
      backend.expectNone('/api/patients');
    });

    it('checks the cédula as the backend does (RN-10)', async () => {
      await open('/pacientes/nuevo');

      await type('documentNumber', '1710034066');

      expect(errorsOf('documentNumber')).toBe('La cédula no es válida: revisa los 10 dígitos.');
    });

    it('rejects a birth date in the future', async () => {
      await open('/pacientes/nuevo');

      await type('birthDate', '2999-01-01');

      expect(errorsOf('birthDate')).toBe('La fecha de nacimiento no puede ser futura.');
    });

    it('creates an adult patient and goes to the list showing them', async () => {
      await open('/pacientes/nuevo');
      await fillAdult();

      await submit();
      const request = backend.expectOne('/api/patients');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({
        documentType: 'Cedula',
        documentNumber: '1710034065',
        firstName: 'Ana',
        lastName: 'Pérez',
        birthDate: '1990-05-20',
        phone: null,
        email: null,
        address: null,
        guardianName: null,
        guardianPhone: null,
      });
      request.flush(existing);
      await settle();

      expect(TestBed.inject(Router).url).toBe('/pacientes?term=1710034065');
      expect(document.querySelector('mat-snack-bar-container')?.textContent).toContain(
        'Paciente guardado.',
      );
    });

    it('checks a passport instead of a cédula and sends it in upper case', async () => {
      await open('/pacientes/nuevo');
      await fillAdult();

      element()
        .querySelector<HTMLInputElement>('mat-radio-button input[value="Passport"]')!
        .click();
      await harness.fixture.whenStable();
      await type('documentNumber', 'ab12');
      expect(errorsOf('documentNumber')).toContain('al menos 5 letras o números');

      await type('documentNumber', 'ab12345');
      await submit();

      const request = backend.expectOne('/api/patients');
      expect(request.request.body.documentType).toBe('Passport');
      expect(request.request.body.documentNumber).toBe('AB12345');
      request.flush({ ...existing, documentType: 'Passport', documentNumber: 'AB12345' });
      await settle();
    });

    it('asks for a guardian for a minor (RN-12)', async () => {
      await open('/pacientes/nuevo');
      await fillAdult();

      await type('birthDate', bornYearsAgo(17));
      expect(element().textContent).toContain('17 años · menor de edad');
      expect(
        element().querySelector('legend.guardian, fieldset.guardian legend')?.textContent,
      ).toContain('obligatorio para menores de edad');
      await submit();

      expect(errorsOf('guardianName')).toBe(
        'Un menor de edad necesita el nombre de su representante.',
      );
      expect(errorsOf('guardianPhone')).toBe(
        'Un menor de edad necesita el teléfono de su representante.',
      );
      backend.expectNone('/api/patients');

      await type('guardianName', 'Rosa Mora');
      await type('guardianPhone', '0997654321');
      await submit();

      const request = backend.expectOne('/api/patients');
      expect(request.request.body.guardianName).toBe('Rosa Mora');
      request.flush(existing);
      await settle();
    });

    it('does not ask for a guardian on the 18th birthday', async () => {
      await open('/pacientes/nuevo');
      await fillAdult();
      await type('birthDate', bornYearsAgo(18));

      await submit();

      backend.expectOne('/api/patients').flush(existing);
      await settle();
    });

    it('marks the document when it already exists', async () => {
      await open('/pacientes/nuevo');
      await fillAdult();

      await submit();
      backend
        .expectOne('/api/patients')
        .flush(
          { code: 'DUPLICATE', detail: 'A patient with that document already exists.' },
          { status: 409, statusText: 'Conflict' },
        );
      await harness.fixture.whenStable();

      expect(alertText()).toBe('Ya existe un paciente con ese documento.');
      expect(errorsOf('documentNumber')).toBe('Ya existe un paciente con ese documento.');
      expect(TestBed.inject(Router).url).toBe('/pacientes/nuevo');
      expect(element().textContent).not.toContain('already exists');
    });

    it('marks the guardian when the API applies RN-12', async () => {
      await open('/pacientes/nuevo');
      await fillAdult();

      await submit();
      backend
        .expectOne('/api/patients')
        .flush({ code: 'RN-12' }, { status: 422, statusText: 'Unprocessable Entity' });
      await harness.fixture.whenStable();

      const message = 'Un paciente menor de edad necesita un representante con nombre y teléfono.';
      expect(alertText()).toBe(message);
      expect(errorsOf('guardianName')).toBe(message);
      expect(errorsOf('guardianPhone')).toBe(message);
    });
  });

  describe('existing patient', () => {
    const openExisting = async (patient: Patient = existing) => {
      await open('/pacientes/p-1');
      backend.expectOne('/api/patients/p-1').flush(patient);
      await harness.fixture.whenStable();
    };

    it('loads the patient and saves the whole record', async () => {
      await openExisting();
      expect(element().querySelector('h1')?.textContent).toContain('Editar paciente');
      expect(field('firstName').value).toBe('Ana');
      expect(field('phone').value).toBe('0991234567');

      await type('phone', '');
      await submit();

      const request = backend.expectOne('/api/patients/p-1');
      expect(request.request.method).toBe('PUT');
      expect(request.request.body.phone).toBeNull();
      request.flush({ ...existing, phone: null });
      await settle();
      expect(TestBed.inject(Router).url).toBe('/pacientes?term=1710034065');
    });

    it('explains a patient that does not exist', async () => {
      await open('/pacientes/p-1');

      backend
        .expectOne('/api/patients/p-1')
        .flush({ code: 'NOT-FOUND' }, { status: 404, statusText: 'Not Found' });
      await harness.fixture.whenStable();

      expect(alertText()).toContain('El paciente no existe o ya no está disponible.');
      expect(element().querySelector('form')).toBeNull();
    });

    it('deactivates after confirming', async () => {
      await openExisting();

      button('Desactivar paciente').click();
      await settle();
      expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
        'Ana Pérez dejará de aparecer',
      );
      button('Desactivar').click();
      await settle();

      const request = backend.expectOne('/api/patients/p-1/deactivate');
      expect(request.request.method).toBe('POST');
      request.flush(null, { status: 204, statusText: 'No Content' });
      await settle();

      expect(element().querySelector('.status')?.textContent).toContain('Inactivo');
      expect(button('Activar paciente')).toBeDefined();
      expect(document.querySelector('mat-snack-bar-container')?.textContent).toContain(
        'Paciente desactivado.',
      );
    });

    it('does nothing when the deactivation is cancelled', async () => {
      await openExisting();

      button('Desactivar paciente').click();
      await settle();
      button('Cancelar').click();
      await settle();

      backend.expectNone('/api/patients/p-1/deactivate');
      expect(element().querySelector('.status')?.textContent).toContain('Activo');
    });

    it('activates an inactive patient without asking', async () => {
      await openExisting({ ...existing, isActive: false });

      button('Activar paciente').click();
      await settle();
      backend
        .expectOne('/api/patients/p-1/activate')
        .flush(null, { status: 204, statusText: 'No Content' });
      await settle();

      expect(element().querySelector('.status')?.textContent?.trim()).toBe('Activo');
    });
  });
  it('has unsaved changes only after the user edits, and none once saved', async () => {
    await open('/pacientes/nuevo');
    const page = harness.routeDebugElement!.componentInstance as PatientFormPage;
    expect(page.hasUnsavedChanges()).toBe(false);

    await fillAdult();
    expect(page.hasUnsavedChanges()).toBe(true);

    await submit();
    backend.expectOne('/api/patients').flush(existing);
    await settle();

    expect(page.hasUnsavedChanges()).toBe(false);
  });
  it('moves the focus to the first field with an error when the form is rejected', async () => {
    await open('/pacientes/nuevo');
    await type('documentNumber', '1710034065');

    await submit();

    expect(document.activeElement).toBe(field('firstName'));
    backend.expectNone('/api/patients');
  });
});
