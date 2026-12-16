import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Role } from '../../../../core/auth/auth.models';
import { fakeSession, storeSession } from '../../../../core/auth/auth.testing';
import { provideNoMaterialAnimations } from '../../../../testing/material.testing';
import { Procedure } from '../procedure.models';
import { ProceduresPage } from './procedures-page';

const procedure = (overrides: Partial<Procedure> = {}): Procedure => ({
  id: 'p-1',
  name: 'Limpieza',
  description: 'Profilaxis completa',
  durationMinutes: 45,
  basePrice: 25,
  isActive: true,
  ...overrides,
});

describe('ProceduresPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  const open = async (role: Role | null, url = '/procedimientos') => {
    sessionStorage.clear();
    if (role) {
      storeSession(fakeSession(role));
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'procedimientos', component: ProceduresPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoMaterialAnimations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
  };

  const element = () => harness.fixture.nativeElement as HTMLElement;
  const listRequest = () =>
    backend.expectOne((r) => r.method === 'GET' && r.url === '/api/procedures');
  const respond = async (items: Procedure[]) => {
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

  it('lists the procedures with duration and price', async () => {
    await open('Reception');

    await respond([
      procedure(),
      procedure({
        id: 'p-2',
        name: 'Endodoncia',
        description: null,
        durationMinutes: 90,
        basePrice: 1234.5,
        isActive: false,
      }),
    ]);

    const rows = Array.from(element().querySelectorAll('tr[mat-row]'), (row) =>
      Array.from(row.querySelectorAll('td'), (cell) =>
        cell.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    );
    expect(rows).toEqual([
      ['LimpiezaProfilaxis completa', '45 min', '$25,00', 'Activo'],
      ['Endodoncia', '1 h 30 min', '$1.234,50', 'Inactivo'],
    ]);
    // Name and description are two lines of the first cell.
    expect(element().querySelector('td .name')?.textContent).toBe('Limpieza');
    expect(element().querySelector('td .description')?.textContent).toBe('Profilaxis completa');
  });

  it.each(['Reception', 'Dentist'] as const)('shows %s the list without actions', async (role) => {
    await open(role);
    await respond([procedure()]);

    expect(button('Nuevo procedimiento')).toBeUndefined();
    expect(button('Editar')).toBeUndefined();
    expect(element().querySelectorAll('th')).toHaveLength(4);
  });

  it('keeps "include inactive" in the URL', async () => {
    await open('Admin');
    await respond([procedure()]);

    element().querySelector<HTMLInputElement>('mat-checkbox input')!.click();
    await settle();

    expect(TestBed.inject(Router).url).toBe('/procedimientos?inactivos=1');
    const request = listRequest();
    expect(request.request.params.get('includeInactive')).toBe('true');
    request.flush([]);
    await harness.fixture.whenStable();
    expect(element().textContent).toContain('No hay procedimientos registrados.');
  });

  it('explains a load error and retries', async () => {
    await open('Admin');

    listRequest().flush(null, { status: 0, statusText: 'Unknown Error' });
    await harness.fixture.whenStable();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'No se pudo conectar con el servidor.',
    );

    button('Reintentar')!.click();
    await respond([procedure()]);
    expect(element().querySelectorAll('tr[mat-row]')).toHaveLength(1);
  });

  it('creates a procedure from the dialog and reloads the list', async () => {
    await open('Admin');
    await respond([]);
    expect(element().textContent).toContain('No hay procedimientos activos.');

    button('Nuevo procedimiento')!.click();
    await settle();
    expect(document.querySelector('mat-dialog-container h2')?.textContent).toContain(
      'Nuevo procedimiento',
    );
    const field = (name: string) =>
      document.querySelector<HTMLInputElement>(`mat-dialog-container [formcontrolname="${name}"]`)!;
    for (const [name, value] of [
      ['name', 'Limpieza'],
      ['durationMinutes', '45'],
      ['basePrice', '25'],
    ]) {
      field(name).value = value;
      field(name).dispatchEvent(new Event('input'));
    }
    document.querySelector('mat-dialog-container form')!.dispatchEvent(new Event('submit'));
    await settle();
    backend.expectOne((r) => r.method === 'POST').flush(procedure());
    await settle();

    expect(document.querySelector('mat-snack-bar-container')?.textContent).toContain(
      'Procedimiento guardado.',
    );
    await respond([procedure()]);
    expect(element().querySelectorAll('tr[mat-row]')).toHaveLength(1);
  });

  it('deactivates after confirming and reloads', async () => {
    await open('Admin');
    await respond([procedure()]);

    button('Desactivar')!.click();
    await settle();
    expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
      '«Limpieza» dejará de ofrecerse al agendar citas.',
    );
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'))
      .find((b) => b.textContent?.trim() === 'Desactivar')!
      .click();
    await settle();

    backend
      .expectOne('/api/procedures/p-1/deactivate')
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    await respond([]);
    expect(document.querySelector('mat-snack-bar-container')?.textContent).toContain(
      'Procedimiento desactivado.',
    );
  });

  it('activates without asking and shows an error in Spanish', async () => {
    await open('Admin', '/procedimientos?inactivos=1');
    await respond([procedure({ isActive: false })]);

    button('Activar')!.click();
    await settle();
    backend
      .expectOne('/api/procedures/p-1/activate')
      .flush({ code: 'NOT-FOUND' }, { status: 404, statusText: 'Not Found' });
    await settle();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'El procedimiento no existe o ya no está disponible.',
    );
  });
});
