import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { LoginResponse } from '../../../core/auth/auth.models';
import { AuthService } from '../../../core/auth/auth.service';
import { fakeToken } from '../../../core/auth/auth.testing';
import { LoginPage } from './login-page';

@Component({ template: 'destination' })
class Destination {}

describe('LoginPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  const open = async (url = '/login') => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: LoginPage },
          { path: '**', component: Destination },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    harness = await RouterTestingHarness.create(url);
    backend = TestBed.inject(HttpTestingController);
  };

  const element = () => harness.routeNativeElement as HTMLElement;
  const input = (id: string) => element().querySelector<HTMLInputElement>(`#${id}`)!;
  const type = (id: string, value: string) => {
    input(id).value = value;
    input(id).dispatchEvent(new Event('input'));
  };
  const submit = async () => {
    element().querySelector('form')!.dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
  };
  const fillAndSubmit = async (email = 'recepcion@citadent.test', password = 'secret-password') => {
    type('email', email);
    type('password', password);
    await submit();
  };
  const successResponse = (): LoginResponse => ({
    accessToken: fakeToken({ name: 'Rosa Recepción', email: 'recepcion@citadent.test' }),
    tokenType: 'Bearer',
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    role: 'Reception',
  });

  afterEach(() => backend.verify());

  it('asks for the missing fields without calling the API', async () => {
    await open();

    await submit();

    expect(element().textContent).toContain('Ingresa tu correo.');
    expect(element().textContent).toContain('Ingresa tu contraseña.');
    expect(input('email').getAttribute('aria-invalid')).toBe('true');
    backend.expectNone('/api/auth/login');
  });

  it('rejects an email with a wrong format', async () => {
    await open();

    await fillAndSubmit('no-es-un-correo');

    expect(element().textContent).toContain('Ingresa un correo válido.');
    backend.expectNone('/api/auth/login');
  });

  it('signs in and goes to the agenda', async () => {
    await open();

    await fillAndSubmit('  recepcion@citadent.test ');
    const request = backend.expectOne('/api/auth/login');
    expect(request.request.body).toEqual({
      email: 'recepcion@citadent.test',
      password: 'secret-password',
    });
    expect(element().querySelector('button')!.disabled).toBe(true);
    request.flush(successResponse());
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/agenda');
    expect(TestBed.inject(AuthService).session()?.name).toBe('Rosa Recepción');
  });

  it('goes back to the page it was asked for', async () => {
    await open('/login?returnUrl=%2Fpacientes%3Fterm%3Dana');

    await fillAndSubmit();
    backend.expectOne('/api/auth/login').flush(successResponse());
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/pacientes?term=ana');
  });

  it.each(['//evil.example.com', 'https://evil.example.com', '/login'])(
    'ignores an unsafe return address: %s',
    async (returnUrl) => {
      await open(`/login?returnUrl=${encodeURIComponent(returnUrl)}`);

      await fillAndSubmit();
      backend.expectOne('/api/auth/login').flush(successResponse());
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/agenda');
    },
  );

  it.each([
    [401, 'AUTH-INVALID-CREDENTIALS', 'Correo o contraseña incorrectos.'],
    [
      429,
      'TOO-MANY-ATTEMPTS',
      'Demasiados intentos de inicio de sesión. Espera un minuto e intenta de nuevo.',
    ],
    [400, 'VALIDATION', 'Algunos datos no son válidos. Revisa el formulario.'],
    [0, '', 'No se pudo conectar con el servidor.'],
    [500, 'INTERNAL', 'Ocurrió un error en el servidor. Intenta de nuevo.'],
  ])('explains a failed login (status %s %s)', async (status, code, message) => {
    await open();

    await fillAndSubmit();
    const request = backend.expectOne('/api/auth/login');
    if (status === 0) {
      request.error(new ProgressEvent('error'));
    } else {
      request.flush({ code }, { status, statusText: 'Error' });
    }
    await harness.fixture.whenStable();

    expect(element().querySelector('[role="alert"]')!.textContent).toContain(message);
    expect(element().querySelector('button')!.disabled).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
