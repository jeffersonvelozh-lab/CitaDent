import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { fakeSession, storeSession } from '../../../core/auth/auth.testing';
import { provideNoMaterialAnimations } from '../../../testing/material.testing';
import { User } from '../user.models';
import { UsersPage } from './users-page';

const user = (overrides: Partial<User> = {}): User => ({
  id: 'u-1',
  email: 'lucia.andrade@citadent.test',
  fullName: 'Lucía Andrade',
  role: 'Reception',
  isActive: true,
  ...overrides,
});

/** The signed-in admin, as `fakeSession` names them. */
const self = user({
  id: 'u-session',
  email: 'maria.perez@citadent.test',
  fullName: 'María José Pérez',
  role: 'Admin',
});

describe('UsersPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  const open = async (url = '/usuarios') => {
    sessionStorage.clear();
    storeSession(fakeSession('Admin'));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'usuarios', component: UsersPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoMaterialAnimations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
  };

  const element = () => harness.fixture.nativeElement as HTMLElement;
  const listRequest = () => backend.expectOne((r) => r.method === 'GET' && r.url === '/api/users');
  const respond = async (items: unknown[]) => {
    listRequest().flush(items);
    await harness.fixture.whenStable();
  };
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await harness.fixture.whenStable();
  };
  const rows = () =>
    Array.from(element().querySelectorAll('tr[mat-row]'), (row) =>
      Array.from(row.querySelectorAll('td'), (cell) =>
        cell.textContent?.trim().replace(/\s+/g, ' '),
      ),
    );
  const menuButton = (name: string) =>
    element().querySelector<HTMLButtonElement>(`button[aria-label="Acciones de ${name}"]`);
  const openMenu = async (name: string) => {
    menuButton(name)!.click();
    await settle();
    return Array.from(document.querySelectorAll<HTMLButtonElement>('[mat-menu-item]'));
  };
  const pick = async (name: string, action: string) => {
    (await openMenu(name)).find((b) => b.textContent?.trim() === action)!.click();
    await settle();
  };
  const dialogButton = (label: string) =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button')).find(
      (b) => b.textContent?.trim() === label,
    )!;

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    backend.verify();
  });

  it('lists the users with their email, role and state, and marks the own account', async () => {
    await open();

    await respond([
      self,
      user(),
      user({ id: 'u-2', fullName: 'Pedro Mora', email: 'pedro@citadent.test', role: 'Dentist' }),
      user({ id: 'u-3', fullName: 'Rosa Vera', email: 'rosa@citadent.test', isActive: false }),
    ]);

    expect(rows()).toEqual([
      ['María José Pérez Tu cuenta', 'maria.perez@citadent.test', 'Administración', 'Activo', ''],
      ['Lucía Andrade', 'lucia.andrade@citadent.test', 'Recepción', 'Activo', '⋮'],
      ['Pedro Mora', 'pedro@citadent.test', 'Odontología', 'Activo', 'Se gestiona en Catálogos'],
      ['Rosa Vera', 'rosa@citadent.test', 'Recepción', 'Inactivo', '⋮'],
    ]);
  });

  it('never shows a password hash, even if the API sent one', async () => {
    await open();

    await respond([{ ...user(), passwordHash: 'AQAAAAIAAYagAAAAEHASH' }]);

    expect(element().textContent).not.toContain('AQAAAAIAAYagAAAAEHASH');
    expect(element().querySelectorAll('th')).toHaveLength(5);
  });

  it('filters by role through the URL', async () => {
    await open();
    await respond([self, user()]);

    element().querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
    await settle();
    Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
      .find((o) => o.textContent?.trim() === 'Recepción')!
      .click();
    await settle();

    expect(TestBed.inject(Router).url).toBe('/usuarios?rol=recepcion');
    const request = listRequest();
    expect(request.request.params.get('role')).toBe('Reception');
    expect(request.request.params.has('includeInactive')).toBe(false);
    request.flush([]);
    await harness.fixture.whenStable();
    expect(element().textContent).toContain('No hay usuarios de Recepción activos.');
  });

  it('reads the role and "include inactive" from the URL', async () => {
    await open('/usuarios?rol=odontologia&inactivos=1');

    const request = listRequest();
    expect(request.request.params.get('role')).toBe('Dentist');
    expect(request.request.params.get('includeInactive')).toBe('true');
    request.flush([]);
    await harness.fixture.whenStable();

    expect(element().querySelector('.mat-mdc-select-value')?.textContent?.trim()).toBe(
      'Odontología',
    );
    expect(element().textContent).toContain('No hay usuarios de Odontología registrados.');
  });

  it('ignores an unknown role in the URL', async () => {
    await open('/usuarios?rol=gerencia');

    const request = listRequest();
    expect(request.request.params.has('role')).toBe(false);
    request.flush([]);
    await harness.fixture.whenStable();
    expect(element().textContent).toContain('No hay usuarios activos.');
  });

  it('keeps "include inactive" in the URL', async () => {
    await open();
    await respond([self]);

    element().querySelector<HTMLInputElement>('mat-checkbox input')!.click();
    await settle();

    expect(TestBed.inject(Router).url).toBe('/usuarios?inactivos=1');
    const request = listRequest();
    expect(request.request.params.get('includeInactive')).toBe('true');
    request.flush([]);
    await harness.fixture.whenStable();
  });

  it('explains a load error and retries', async () => {
    await open();

    listRequest().flush(null, { status: 0, statusText: 'Unknown Error' });
    await harness.fixture.whenStable();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'No se pudo conectar con el servidor.',
    );

    Array.from(element().querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent?.trim() === 'Reintentar')!
      .click();
    await respond([self]);
    expect(rows()).toHaveLength(1);
  });

  it('offers the other role and the opposite state', async () => {
    await open('/usuarios?inactivos=1');
    await respond([
      user(),
      user({ id: 'u-4', fullName: 'Jorge Salas', role: 'Admin', isActive: false }),
    ]);

    expect((await openMenu('Lucía Andrade')).map((b) => b.textContent?.trim())).toEqual([
      'Cambiar a Administración',
      'Desactivar',
    ]);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle();
    expect((await openMenu('Jorge Salas')).map((b) => b.textContent?.trim())).toEqual([
      'Cambiar a Recepción',
      'Activar',
    ]);
  });

  it('has no actions for dentists or for the own account', async () => {
    await open();
    await respond([self, user({ id: 'u-2', fullName: 'Pedro Mora', role: 'Dentist' })]);

    expect(menuButton('María José Pérez')).toBeNull();
    expect(menuButton('Pedro Mora')).toBeNull();
  });

  it('changes the role after confirming and reloads', async () => {
    await open();
    await respond([user({ role: 'Admin' })]);

    await pick('Lucía Andrade', 'Cambiar a Recepción');
    expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
      '«Lucía Andrade» dejará de gestionar usuarios y catálogos.',
    );
    dialogButton('Cambiar a Recepción').click();
    await settle();

    const request = backend.expectOne('/api/users/u-1/role');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ role: 'Reception' });
    request.flush(user());
    await settle();
    expect(document.querySelector('mat-snack-bar-container')?.textContent).toContain(
      'Rol cambiado a Recepción.',
    );
    await respond([user()]);
  });

  it('gives the admin role after confirming', async () => {
    await open();
    await respond([user()]);

    await pick('Lucía Andrade', 'Cambiar a Administración');
    dialogButton('Cambiar a Administración').click();
    await settle();

    const request = backend.expectOne('/api/users/u-1/role');
    expect(request.request.body).toEqual({ role: 'Admin' });
    request.flush(user({ role: 'Admin' }));
    await settle();
    await respond([user({ role: 'Admin' })]);
  });

  it('does nothing when the confirmation is cancelled', async () => {
    await open();
    await respond([user()]);

    await pick('Lucía Andrade', 'Desactivar');
    dialogButton('Cancelar').click();
    await settle();

    backend.expectNone('/api/users/u-1/deactivate');
  });

  it('explains in Spanish that the last active admin cannot be deactivated', async () => {
    await open();
    await respond([user({ role: 'Admin' })]);

    await pick('Lucía Andrade', 'Desactivar');
    expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
      '«Lucía Andrade» ya no podrá iniciar sesión.',
    );
    dialogButton('Desactivar').click();
    await settle();

    backend
      .expectOne('/api/users/u-1/deactivate')
      .flush({ code: 'LAST-ADMIN' }, { status: 409, statusText: 'Conflict' });
    await settle();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'Debe quedar al menos un administrador activo.',
    );
    expect(menuButton('Lucía Andrade')!.disabled).toBe(false);
  });

  it('activates without asking', async () => {
    await open('/usuarios?inactivos=1');
    await respond([user({ isActive: false })]);

    await pick('Lucía Andrade', 'Activar');

    backend
      .expectOne('/api/users/u-1/activate')
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    expect(document.querySelector('mat-snack-bar-container')?.textContent).toContain(
      'Usuario activado.',
    );
    await respond([user()]);
  });
});
