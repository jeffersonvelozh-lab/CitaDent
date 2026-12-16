import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from './app.routes';

describe('App routes', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
  });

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

  it('shows the not-found page for an unknown route', async () => {
    const harness = await RouterTestingHarness.create('/no-existe');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(
      'Página no encontrada',
    );
  });

  it('renders the login page outside the layout', async () => {
    const harness = await RouterTestingHarness.create('/login');

    expect(harness.fixture.nativeElement.querySelector('app-shell')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('CitaDent');
  });
});
