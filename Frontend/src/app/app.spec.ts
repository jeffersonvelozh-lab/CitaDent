import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from './app.routes';
import { fakeSession, storeSession } from './core/auth/auth.testing';

describe('App routes', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  describe('with a session', () => {
    beforeEach(() => storeSession(fakeSession('Admin')));

    it('redirects the root to the agenda inside the layout', async () => {
      const harness = await RouterTestingHarness.create('/');
      const element: HTMLElement = harness.fixture.nativeElement;

      expect(TestBed.inject(Router).url).toBe('/agenda');
      expect(element.querySelector('nav[aria-label="Navegación principal"]')).not.toBeNull();
      expect(element.querySelector('main h1')?.textContent).toContain('Agenda');
    });

    it.each([
      ['/pacientes', 'Pacientes'],
      ['/catalogos', 'Catálogos'],
      ['/usuarios', 'Usuarios'],
    ])('renders %s inside the layout', async (url, heading) => {
      const harness = await RouterTestingHarness.create(url);

      expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(heading);
      expect(harness.fixture.nativeElement.querySelector('app-shell')).not.toBeNull();
    });

    it('opens the procedures tab of the catalogs by default', async () => {
      await RouterTestingHarness.create('/catalogos');

      expect(TestBed.inject(Router).url).toBe('/catalogos/procedimientos');
    });

    it('shows the not-found page for an unknown route', async () => {
      const harness = await RouterTestingHarness.create('/no-existe');

      expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(
        'Página no encontrada',
      );
    });
  });

  describe('without a session', () => {
    it.each(['/', '/agenda', '/pacientes', '/usuarios', '/no-existe'])(
      'sends %s to the login',
      async (url) => {
        await RouterTestingHarness.create(url);

        expect(TestBed.inject(Router).url).toMatch(/^\/login\?returnUrl=/);
      },
    );

    it('renders the login page outside the layout', async () => {
      const harness = await RouterTestingHarness.create('/login');

      expect(harness.fixture.nativeElement.querySelector('app-shell')).toBeNull();
      expect(harness.routeNativeElement?.querySelector('form')).not.toBeNull();
    });
  });

  it('keeps a dentist out of booking appointments', async () => {
    storeSession(fakeSession('Dentist'));

    await RouterTestingHarness.create('/agenda/nueva');

    expect(TestBed.inject(Router).url).toBe('/agenda');
  });

  it('lets Reception book appointments', async () => {
    storeSession(fakeSession('Reception'));

    const harness = await RouterTestingHarness.create('/agenda/nueva');

    expect(TestBed.inject(Router).url).toBe('/agenda/nueva');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Agendar cita');
  });

  it('keeps Reception out of the users page', async () => {
    storeSession(fakeSession('Reception'));

    await RouterTestingHarness.create('/usuarios');

    expect(TestBed.inject(Router).url).toBe('/agenda');
  });
});
