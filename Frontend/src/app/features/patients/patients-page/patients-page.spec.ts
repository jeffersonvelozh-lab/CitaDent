import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { PagedResult } from '../../../core/api/paged-result';
import { Role } from '../../../core/auth/auth.models';
import { fakeSession, storeSession } from '../../../core/auth/auth.testing';
import { ageOn, clinicToday } from '../../../core/time/clinic-date';
import { Patient } from '../patient.models';
import { PatientsPage, SEARCH_DEBOUNCE_MS } from './patients-page';

const patient = (overrides: Partial<Patient> = {}): Patient => ({
  id: crypto.randomUUID(),
  documentType: 'Cedula',
  documentNumber: '1710034065',
  firstName: 'Ana Lucía',
  lastName: 'Pérez Mora',
  birthDate: '1990-05-20',
  phone: '0991234567',
  email: null,
  address: null,
  guardianName: null,
  guardianPhone: null,
  isActive: true,
  ...overrides,
});

const pageOf = (items: Patient[], page = 1, totalCount = items.length): PagedResult<Patient> => ({
  items,
  page,
  pageSize: 20,
  totalCount,
});

describe('PatientsPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;

  const open = async (url = '/pacientes') => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'pacientes', component: PatientsPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
  };

  const element = () => harness.fixture.nativeElement as HTMLElement;
  const text = () => element().textContent ?? '';
  const searchRequest = () => backend.expectOne((r) => r.url === '/api/patients');
  const respond = async (request: TestRequest, body: PagedResult<Patient>) => {
    request.flush(body);
    await harness.fixture.whenStable();
  };
  const url = () => TestBed.inject(Router).url;
  const settle = async (ms = 0) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    await harness.fixture.whenStable();
  };

  afterEach(() => backend.verify());

  it('lists the patients with their document, age and phone', async () => {
    await open();

    await respond(
      searchRequest(),
      pageOf([
        patient(),
        patient({
          documentType: 'Passport',
          documentNumber: 'AB12345',
          firstName: 'John',
          lastName: 'Smith',
          birthDate: '2015-01-10',
          phone: null,
          isActive: false,
        }),
      ]),
    );

    const rows = Array.from(element().querySelectorAll('tr[mat-row]'), (row) =>
      Array.from(row.querySelectorAll('td'), (cell) => cell.textContent?.trim()),
    );
    expect(rows).toEqual([
      [
        'Ana Lucía Pérez Mora',
        'Cédula 1710034065',
        `${ageOn('1990-05-20', clinicToday())} años`,
        '0991234567',
        'Activo',
        'Odontograma',
      ],
      [
        'John Smith',
        'Pasaporte AB12345',
        `${ageOn('2015-01-10', clinicToday())} años`,
        '—',
        'Inactivo',
        'Odontograma',
      ],
    ]);
    expect(text()).toContain('2 pacientes');
    expect(element().querySelector('mat-paginator')).toBeNull();
  });

  it('shows a loading bar until the answer arrives', async () => {
    await open();
    expect(element().querySelector('mat-progress-bar')).not.toBeNull();

    await respond(searchRequest(), pageOf([patient()]));

    expect(element().querySelector('mat-progress-bar')).toBeNull();
  });

  it('reads the search from the URL', async () => {
    await open('/pacientes?term=ana&page=2&inactivos=1');

    const request = searchRequest();
    expect(request.request.params.get('term')).toBe('ana');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('includeInactive')).toBe('true');
    await respond(request, pageOf([patient()], 2, 21));

    expect(element().querySelector<HTMLInputElement>('input[type="search"]')!.value).toBe('ana');
    expect(element().querySelector<HTMLInputElement>('mat-checkbox input')!.checked).toBe(true);
  });

  it('waits for the user to stop typing, then puts the term in the URL', async () => {
    await open('/pacientes?page=3');
    await respond(searchRequest(), pageOf([], 3, 45));

    const input = element().querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = 'Pérez';
    input.dispatchEvent(new Event('input'));
    await settle();
    backend.expectNone((r) => r.url === '/api/patients');

    await settle(SEARCH_DEBOUNCE_MS + 50);

    expect(url()).toBe('/pacientes?term=P%C3%A9rez');
    const request = searchRequest();
    expect(request.request.params.get('term')).toBe('Pérez');
    expect(request.request.params.get('page')).toBe('1');
    await respond(request, pageOf([]));
    expect(text()).toContain('No hay pacientes que coincidan con «Pérez».');
  });

  it('includes inactive patients and goes back to the first page', async () => {
    await open('/pacientes?page=2');
    await respond(searchRequest(), pageOf([patient()], 2, 25));

    element().querySelector<HTMLInputElement>('mat-checkbox input')!.click();
    await settle();

    expect(url()).toBe('/pacientes?inactivos=1');
    await respond(searchRequest(), pageOf([patient()]));
  });

  it('moves between pages', async () => {
    await open();
    await respond(searchRequest(), pageOf([patient()], 1, 45));
    expect(text()).toContain('Página 1 de 3');

    element().querySelector<HTMLButtonElement>('button[aria-label="Página siguiente"]')!.click();
    await settle();

    expect(url()).toBe('/pacientes?page=2');
    const request = searchRequest();
    expect(request.request.params.get('page')).toBe('2');
    await respond(request, pageOf([patient()], 2, 45));
    expect(text()).toContain('Página 2 de 3');
  });

  it('says when there are no patients yet', async () => {
    await open();

    await respond(searchRequest(), pageOf([]));

    expect(text()).toContain('Aún no hay pacientes registrados.');
    expect(element().querySelector('table')).toBeNull();
  });

  it('explains an error in Spanish and retries', async () => {
    await open();

    searchRequest().flush({ code: 'INTERNAL' }, { status: 500, statusText: 'Server Error' });
    await harness.fixture.whenStable();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain(
      'Ocurrió un error en el servidor. Intenta de nuevo.',
    );
    expect(element().querySelector('mat-progress-bar')).toBeNull();

    element().querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    await settle();
    await respond(searchRequest(), pageOf([patient()]));

    expect(element().querySelector('[role="alert"]')).toBeNull();
    expect(element().querySelectorAll('tr[mat-row]')).toHaveLength(1);
  });
});

describe('PatientsPage actions by role', () => {
  const openAs = async (role: Role) => {
    sessionStorage.clear();
    storeSession(fakeSession(role));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'pacientes', component: PatientsPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const harness = await RouterTestingHarness.create('/pacientes');
    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url === '/api/patients')
      .flush(pageOf([patient({ id: 'p-1' })]));
    await harness.fixture.whenStable();
    return harness.fixture.nativeElement as HTMLElement;
  };

  it.each(['Admin', 'Reception'] as const)('lets %s create and edit patients', async (role) => {
    const element = await openAs(role);

    expect(element.querySelector('a[href="/pacientes/nuevo"]')?.textContent).toContain(
      'Nuevo paciente',
    );
    expect(element.querySelector('td a')?.getAttribute('href')).toBe('/pacientes/p-1');
  });

  it.each(['Admin', 'Reception', 'Dentist'] as const)(
    'links to the odontogram of each patient for %s',
    async (role) => {
      const link = (await openAs(role)).querySelector('a[href="/pacientes/p-1/odontograma"]');

      expect(link?.getAttribute('aria-label')).toBe('Odontograma de Ana Lucía Pérez Mora');
    },
  );

  it('shows the list to a dentist without links to edit', async () => {
    const element = await openAs('Dentist');

    expect(element.querySelector('a[href="/pacientes/nuevo"]')).toBeNull();
    expect(element.querySelector('a[href="/pacientes/p-1"]')).toBeNull();
    expect(element.querySelector('td')?.textContent).toContain('Ana Lucía Pérez Mora');
  });
});
