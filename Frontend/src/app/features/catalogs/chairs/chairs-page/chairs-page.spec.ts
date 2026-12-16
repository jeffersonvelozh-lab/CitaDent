import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Role } from '../../../../core/auth/auth.models';
import { fakeSession, storeSession } from '../../../../core/auth/auth.testing';
import { provideNoMaterialAnimations } from '../../../../testing/material.testing';
import { Chair } from '../chair.models';
import { ChairsPage } from './chairs-page';

const chair = (overrides: Partial<Chair> = {}): Chair => ({
  id: 'c-1',
  name: 'Sillón 1',
  isActive: true,
  ...overrides,
});

describe('ChairsPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  const open = async (role: Role | null, url = '/sillones') => {
    sessionStorage.clear();
    if (role) {
      storeSession(fakeSession(role));
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'sillones', component: ChairsPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoMaterialAnimations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
  };

  const element = () => harness.fixture.nativeElement as HTMLElement;
  const listRequest = () => backend.expectOne((r) => r.method === 'GET' && r.url === '/api/chairs');
  const respond = async (items: Chair[]) => {
    listRequest().flush(items);
    await harness.fixture.whenStable();
  };
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await harness.fixture.whenStable();
  };
  const button = (label: string) =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === label,
    );

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    backend.verify();
  });

  it('lists the chairs with their state', async () => {
    await open('Reception');

    await respond([chair(), chair({ id: 'c-2', name: 'Sillón 2', isActive: false })]);

    const rows = Array.from(element().querySelectorAll('tr[mat-row]'), (row) =>
      Array.from(row.querySelectorAll('td'), (cell) => cell.textContent?.trim()),
    );
    expect(rows).toEqual([
      ['Sillón 1', 'Activo'],
      ['Sillón 2', 'Inactivo'],
    ]);
  });

  it.each(['Reception', 'Dentist'] as const)('shows %s the list without actions', async (role) => {
    await open(role);
    await respond([chair()]);

    expect(button('Nuevo sillón')).toBeUndefined();
    expect(button('Renombrar')).toBeUndefined();
    expect(button('Desactivar')).toBeUndefined();
    expect(element().querySelectorAll('th')).toHaveLength(2);
  });

  it('keeps "include inactive" in the URL', async () => {
    await open('Admin');
    await respond([chair()]);

    element().querySelector<HTMLInputElement>('mat-checkbox input')!.click();
    await settle();

    expect(TestBed.inject(Router).url).toBe('/sillones?inactivos=1');
    const request = listRequest();
    expect(request.request.params.get('includeInactive')).toBe('true');
    request.flush([]);
    await harness.fixture.whenStable();
    expect(element().textContent).toContain('No hay sillones registrados.');
  });

  it('explains a load error and retries', async () => {
    await open('Admin');

    listRequest().flush(null, { status: 0, statusText: 'Unknown Error' });
    await harness.fixture.whenStable();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'No se pudo conectar con el servidor.',
    );

    button('Reintentar')!.click();
    await respond([chair()]);
    expect(element().querySelectorAll('tr[mat-row]')).toHaveLength(1);
  });

  it('creates a chair from the dialog and reloads the list', async () => {
    await open('Admin');
    await respond([]);
    expect(element().textContent).toContain('No hay sillones activos.');

    button('Nuevo sillón')!.click();
    await settle();
    const name = document.querySelector<HTMLInputElement>(
      'mat-dialog-container [formcontrolname="name"]',
    )!;
    name.value = 'Sillón 1';
    name.dispatchEvent(new Event('input'));
    document.querySelector('mat-dialog-container form')!.dispatchEvent(new Event('submit'));
    await settle();
    backend.expectOne((r) => r.method === 'POST').flush(chair());
    await settle();

    expect(document.querySelector('mat-snack-bar-container')?.textContent).toContain(
      'Sillón guardado.',
    );
    await respond([chair()]);
    expect(element().querySelectorAll('tr[mat-row]')).toHaveLength(1);
  });

  it('opens the dialog with the chair to rename it', async () => {
    await open('Admin');
    await respond([chair()]);

    button('Renombrar')!.click();
    await settle();

    expect(document.querySelector('mat-dialog-container h2')?.textContent).toContain(
      'Renombrar sillón',
    );
    expect(
      document.querySelector<HTMLInputElement>('mat-dialog-container [formcontrolname="name"]')!
        .value,
    ).toBe('Sillón 1');
  });

  it('deactivates after confirming and reloads', async () => {
    await open('Admin');
    await respond([chair()]);

    button('Desactivar')!.click();
    await settle();
    expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
      '«Sillón 1» dejará de ofrecerse al agendar citas.',
    );
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'))
      .find((b) => b.textContent?.trim() === 'Desactivar')!
      .click();
    await settle();

    backend
      .expectOne('/api/chairs/c-1/deactivate')
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    await respond([]);
    expect(document.querySelector('mat-snack-bar-container')?.textContent).toContain(
      'Sillón desactivado.',
    );
  });

  it('does not deactivate when the confirmation is cancelled', async () => {
    await open('Admin');
    await respond([chair()]);

    button('Desactivar')!.click();
    await settle();
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'))
      .find((b) => b.textContent?.trim() === 'Cancelar')!
      .click();
    await settle();

    backend.expectNone('/api/chairs/c-1/deactivate');
  });

  it('activates without asking and shows an error in Spanish', async () => {
    await open('Admin', '/sillones?inactivos=1');
    await respond([chair({ isActive: false })]);

    button('Activar')!.click();
    await settle();
    backend
      .expectOne('/api/chairs/c-1/activate')
      .flush({ code: 'NOT-FOUND' }, { status: 404, statusText: 'Not Found' });
    await settle();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'El sillón no existe o ya no está disponible.',
    );
  });
});
