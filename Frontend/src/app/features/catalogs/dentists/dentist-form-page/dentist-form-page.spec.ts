import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { provideNoMaterialAnimations } from '../../../../testing/material.testing';
import { Dentist } from '../dentist.models';
import { DentistFormPage } from './dentist-form-page';

@Component({ template: 'list' })
class ListStub {}

const existing: Dentist = {
  id: 'd-1',
  userId: 'u-1',
  firstName: 'Valeria',
  lastName: 'Ruiz',
  specialty: 'Endodoncia',
  licenseNumber: 'MSP-123',
  isActive: true,
  weeklySchedule: [],
};

describe('DentistFormPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  const open = async (url: string) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'catalogos/odontologos', component: ListStub },
          { path: 'catalogos/odontologos/nuevo', component: DentistFormPage },
          { path: 'catalogos/odontologos/:id', component: DentistFormPage },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoMaterialAnimations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
  };
  const openExisting = async () => {
    await open('/catalogos/odontologos/d-1');
    backend.expectOne('/api/dentists/d-1').flush(existing);
    await harness.fixture.whenStable();
  };

  const element = () => harness.fixture.nativeElement as HTMLElement;
  const field = (name: string) =>
    element().querySelector<HTMLInputElement>(`[formcontrolname="${name}"]`);
  const type = async (name: string, value: string) => {
    const input = field(name)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    await harness.fixture.whenStable();
  };
  const fillNew = async () => {
    await type('email', ' Valeria@Clinica.EC ');
    await type('password', 'una clave larga');
    await type('firstName', ' Valeria ');
    await type('lastName', 'Ruiz');
    await type('licenseNumber', 'MSP-123');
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
  const errorOf = (name: string) =>
    field(name)!.closest('mat-form-field')?.querySelector('mat-error')?.textContent?.trim();

  afterEach(() => backend.verify());

  it('asks for the account and the professional data of a new dentist', async () => {
    await open('/catalogos/odontologos/nuevo');
    expect(element().querySelector('h2')?.textContent).toContain('Nuevo odontólogo');

    await submit();

    expect(alertText()).toBe('Revisa los campos marcados.');
    expect(errorOf('email')).toBe('Ingresa el correo.');
    expect(errorOf('password')).toBe('Ingresa la contraseña.');
    expect(errorOf('firstName')).toBe('Ingresa los nombres.');
    expect(errorOf('lastName')).toBe('Ingresa los apellidos.');
    expect(errorOf('licenseNumber')).toBe('Ingresa el número de licencia.');
    backend.expectNone('/api/dentists');
  });

  it('rejects an email the backend would reject', async () => {
    await open('/catalogos/odontologos/nuevo');

    await type('email', 'valeria@clinica');

    expect(errorOf('email')).toBe('Ingresa un correo válido, por ejemplo nombre@clinica.ec.');
  });

  it('asks for a password of at least 12 characters', async () => {
    await open('/catalogos/odontologos/nuevo');

    await type('password', 'corta');

    expect(errorOf('password')).toBe('La contraseña debe tener al menos 12 caracteres.');
  });

  it('shows and hides the password', async () => {
    await open('/catalogos/odontologos/nuevo');
    const toggle = Array.from(element().querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Mostrar',
    )!;
    expect(field('password')!.type).toBe('password');

    toggle.click();
    await harness.fixture.whenStable();

    expect(field('password')!.type).toBe('text');
    expect(toggle.textContent?.trim()).toBe('Ocultar');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
  });

  it('limits the length of every field', async () => {
    await open('/catalogos/odontologos/nuevo');

    expect(field('email')!.maxLength).toBe(150);
    expect(field('firstName')!.maxLength).toBe(80);
    expect(field('lastName')!.maxLength).toBe(80);
    expect(field('licenseNumber')!.maxLength).toBe(30);
    expect(field('specialty')!.maxLength).toBe(80);
  });

  it('registers a dentist and goes back to the list', async () => {
    await open('/catalogos/odontologos/nuevo');
    await fillNew();

    await submit();
    const request = backend.expectOne('/api/dentists');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      email: 'valeria@clinica.ec',
      password: 'una clave larga',
      firstName: 'Valeria',
      lastName: 'Ruiz',
      licenseNumber: 'MSP-123',
      specialty: null,
    });
    request.flush(existing);
    await settle();

    expect(TestBed.inject(Router).url).toBe('/catalogos/odontologos');
    expect(document.querySelector('mat-snack-bar-container')?.textContent).toContain(
      'Odontólogo guardado.',
    );
  });

  it('explains a taken email or license when registering, without guessing which', async () => {
    await open('/catalogos/odontologos/nuevo');
    await fillNew();

    await submit();
    backend
      .expectOne('/api/dentists')
      .flush({ code: 'DUPLICATE' }, { status: 409, statusText: 'Conflict' });
    await settle();

    expect(alertText()).toBe(
      'Ya existe un usuario con ese correo o un odontólogo con esa licencia.',
    );
    expect(element().querySelector('mat-error')).toBeNull();
    expect(element().textContent).not.toContain('Editar horario');
    expect(TestBed.inject(Router).url).toBe('/catalogos/odontologos/nuevo');
  });

  it('edits only the professional data of a dentist', async () => {
    await openExisting();

    expect(element().querySelector('h2')?.textContent).toContain('Editar odontólogo');
    expect(element().querySelector('.subtitle')?.textContent).toBe('Valeria Ruiz');
    expect(field('email')).toBeNull();
    expect(field('password')).toBeNull();
    expect(element().textContent).toContain('se cambian en Usuarios');
    const scheduleLink = Array.from(element().querySelectorAll('a')).find(
      (a) => a.textContent?.trim() === 'Editar horario',
    );
    expect(scheduleLink?.getAttribute('href')).toBe('/catalogos/odontologos/d-1/horario');
    expect(field('licenseNumber')!.value).toBe('MSP-123');
    expect(field('specialty')!.value).toBe('Endodoncia');

    await type('specialty', ' ');
    await submit();

    const request = backend.expectOne('/api/dentists/d-1');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      firstName: 'Valeria',
      lastName: 'Ruiz',
      licenseNumber: 'MSP-123',
      specialty: null,
    });
    request.flush({ ...existing, specialty: null });
    await settle();
    expect(TestBed.inject(Router).url).toBe('/catalogos/odontologos');
  });

  it('marks the license when it is taken while editing', async () => {
    await openExisting();

    await type('licenseNumber', 'MSP-456');
    await submit();
    backend
      .expectOne('/api/dentists/d-1')
      .flush({ code: 'DUPLICATE' }, { status: 409, statusText: 'Conflict' });
    await settle();

    expect(errorOf('licenseNumber')).toBe('Ya existe un odontólogo con esa licencia.');
  });

  it('explains a dentist that does not exist', async () => {
    await open('/catalogos/odontologos/d-9');

    backend
      .expectOne('/api/dentists/d-9')
      .flush({ code: 'NOT-FOUND' }, { status: 404, statusText: 'Not Found' });
    await harness.fixture.whenStable();

    expect(alertText()).toContain('El odontólogo no existe o ya no está disponible.');
    expect(element().querySelector('form')).toBeNull();
  });
  it('has unsaved changes only after the user edits, and none once saved', async () => {
    await open('/catalogos/odontologos/nuevo');
    const page = harness.routeDebugElement!.componentInstance as DentistFormPage;
    expect(page.hasUnsavedChanges()).toBe(false);

    await fillNew();
    expect(page.hasUnsavedChanges()).toBe(true);

    await submit();
    backend.expectOne('/api/dentists').flush(existing);
    await settle();

    expect(page.hasUnsavedChanges()).toBe(false);
  });
  it('moves the focus to the first field with an error when the form is rejected', async () => {
    await open('/catalogos/odontologos/nuevo');

    await submit();

    expect(document.activeElement).toBe(field('email'));
    backend.expectNone('/api/dentists');
  });
});
