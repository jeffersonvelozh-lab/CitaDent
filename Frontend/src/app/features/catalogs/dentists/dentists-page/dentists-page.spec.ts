import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Role } from '../../../../core/auth/auth.models';
import { fakeSession, storeSession } from '../../../../core/auth/auth.testing';
import { provideNoMaterialAnimations } from '../../../../testing/material.testing';
import { Dentist } from '../dentist.models';
import { DentistsPage } from './dentists-page';

const dentist = (overrides: Partial<Dentist> = {}): Dentist => ({
  id: 'd-1',
  userId: 'u-1',
  firstName: 'Valeria',
  lastName: 'Ruiz',
  specialty: 'Endodoncia',
  licenseNumber: 'MSP-123',
  isActive: true,
  weeklySchedule: [
    { day: 'Monday', start: '08:00:00', end: '12:00:00' },
    { day: 'Wednesday', start: '09:00:00', end: '12:00:00' },
  ],
  ...overrides,
});

describe('DentistsPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  const open = async (role: Role | null, url = '/catalogos/odontologos') => {
    sessionStorage.clear();
    if (role) {
      storeSession(fakeSession(role));
    }
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'catalogos/odontologos', component: DentistsPage }]),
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
    backend.expectOne((r) => r.method === 'GET' && r.url === '/api/dentists');
  const respond = async (items: Dentist[]) => {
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
  const link = (label: string) =>
    Array.from(element().querySelectorAll<HTMLAnchorElement>('a')).find(
      (a) => a.textContent?.trim() === label,
    );

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    backend.verify();
  });

  it('lists the dentists with their license and how many days they work', async () => {
    await open('Reception');

    await respond([
      dentist(),
      dentist({
        id: 'd-2',
        firstName: 'Andrés',
        lastName: 'Mora',
        specialty: null,
        licenseNumber: 'MSP-456',
        isActive: false,
        weeklySchedule: [],
      }),
    ]);

    const rows = Array.from(element().querySelectorAll('tr[mat-row]'), (row) =>
      Array.from(row.querySelectorAll('td'), (cell) =>
        cell.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    );
    expect(rows).toEqual([
      ['Valeria RuizEndodoncia', 'MSP-123', '2 días', 'Activo'],
      ['Andrés Mora', 'MSP-456', 'Sin horario', 'Inactivo'],
    ]);
    expect(element().querySelector('td .specialty')?.textContent).toBe('Endodoncia');
    expect(element().querySelectorAll('td.no-schedule')).toHaveLength(1);
  });

  it.each(['Reception', 'Dentist'] as const)('shows %s the list without actions', async (role) => {
    await open(role);
    await respond([dentist()]);

    expect(link('Nuevo odontólogo')).toBeUndefined();
    expect(link('Editar')).toBeUndefined();
    expect(link('Horario')).toBeUndefined();
    expect(button('Desactivar')).toBeUndefined();
    expect(element().querySelectorAll('th')).toHaveLength(4);
  });

  it('links Admin to the form to add or edit a dentist', async () => {
    await open('Admin');
    await respond([dentist()]);

    expect(link('Nuevo odontólogo')?.getAttribute('href')).toBe('/catalogos/odontologos/nuevo');
    expect(link('Editar')?.getAttribute('href')).toBe('/catalogos/odontologos/d-1');
    expect(link('Horario')?.getAttribute('href')).toBe('/catalogos/odontologos/d-1/horario');
  });

  it('keeps "include inactive" in the URL', async () => {
    await open('Admin');
    await respond([dentist()]);

    element().querySelector<HTMLInputElement>('mat-checkbox input')!.click();
    await settle();

    expect(TestBed.inject(Router).url).toBe('/catalogos/odontologos?inactivos=1');
    const request = listRequest();
    expect(request.request.params.get('includeInactive')).toBe('true');
    request.flush([]);
    await harness.fixture.whenStable();
    expect(element().textContent).toContain('No hay odontólogos registrados.');
  });

  it('explains a load error and retries', async () => {
    await open('Admin');

    listRequest().flush(null, { status: 0, statusText: 'Unknown Error' });
    await harness.fixture.whenStable();
    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'No se pudo conectar con el servidor.',
    );

    button('Reintentar')!.click();
    await respond([]);
    expect(element().textContent).toContain('No hay odontólogos activos.');
  });

  it('deactivates after confirming and reloads', async () => {
    await open('Admin');
    await respond([dentist()]);

    button('Desactivar')!.click();
    await settle();
    expect(document.querySelector('mat-dialog-container')?.textContent).toContain(
      '«Valeria Ruiz» no podrá iniciar sesión y dejará de ofrecerse al agendar citas.',
    );
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'))
      .find((b) => b.textContent?.trim() === 'Desactivar')!
      .click();
    await settle();

    backend
      .expectOne('/api/dentists/d-1/deactivate')
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    await respond([]);
    expect(document.querySelector('mat-snack-bar-container')?.textContent).toContain(
      'Odontólogo desactivado.',
    );
  });

  it('does not deactivate when the confirmation is cancelled', async () => {
    await open('Admin');
    await respond([dentist()]);

    button('Desactivar')!.click();
    await settle();
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'))
      .find((b) => b.textContent?.trim() === 'Cancelar')!
      .click();
    await settle();

    backend.expectNone('/api/dentists/d-1/deactivate');
  });

  it('activates without asking and shows an error in Spanish', async () => {
    await open('Admin', '/catalogos/odontologos?inactivos=1');
    await respond([dentist({ isActive: false })]);

    button('Activar')!.click();
    await settle();
    backend
      .expectOne('/api/dentists/d-1/activate')
      .flush({ code: 'NOT-FOUND' }, { status: 404, statusText: 'Not Found' });
    await settle();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'El odontólogo no existe o ya no está disponible.',
    );
  });
});
