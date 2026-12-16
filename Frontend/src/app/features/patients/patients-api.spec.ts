import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PatientRequest } from './patient.models';
import { PatientsApi } from './patients-api';

describe('PatientsApi', () => {
  let api: PatientsApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(PatientsApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('searches with only the page and size by default', () => {
    api.search({ term: '   ', includeInactive: false, page: 1 }).subscribe();

    const request = backend.expectOne((r) => r.url === '/api/patients');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.keys().sort()).toEqual(['page', 'pageSize']);
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('pageSize')).toBe('20');
    request.flush({ items: [], page: 1, pageSize: 20, totalCount: 0 });
  });

  it('sends the trimmed term, inactive patients and the page', () => {
    api.search({ term: '  Pérez 17 ', includeInactive: true, page: 3 }).subscribe();

    const request = backend.expectOne((r) => r.url === '/api/patients');
    expect(request.request.params.get('term')).toBe('Pérez 17');
    expect(request.request.params.get('includeInactive')).toBe('true');
    expect(request.request.params.get('page')).toBe('3');
    request.flush({ items: [], page: 3, pageSize: 20, totalCount: 0 });
  });

  it('gets one patient', () => {
    api.get('0193f0c2-0000-7000-8000-000000000001').subscribe();

    backend.expectOne('/api/patients/0193f0c2-0000-7000-8000-000000000001').flush({});
  });

  const request: PatientRequest = {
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
  };

  it('creates a patient', () => {
    api.create(request).subscribe();

    const call = backend.expectOne('/api/patients');
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual(request);
    call.flush({});
  });

  it('updates a patient with the whole body', () => {
    api.update('abc', request).subscribe();

    const call = backend.expectOne('/api/patients/abc');
    expect(call.request.method).toBe('PUT');
    expect(call.request.body).toEqual(request);
    call.flush({});
  });

  it.each(['activate', 'deactivate'] as const)('can %s a patient', (action) => {
    api[action]('abc').subscribe();

    const call = backend.expectOne(`/api/patients/abc/${action}`);
    expect(call.request.method).toBe('POST');
    call.flush(null, { status: 204, statusText: 'No Content' });
  });
});
