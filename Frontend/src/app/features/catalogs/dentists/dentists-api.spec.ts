import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { RegisterDentistRequest } from './dentist.models';
import { DentistsApi } from './dentists-api';

describe('DentistsApi', () => {
  let api: DentistsApi;
  let backend: HttpTestingController;
  const request: RegisterDentistRequest = {
    email: 'valeria@clinica.ec',
    password: 'una clave larga',
    firstName: 'Valeria',
    lastName: 'Ruiz',
    licenseNumber: 'MSP-123',
    specialty: null,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(DentistsApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('lists the active dentists by default', () => {
    api.list().subscribe();

    const call = backend.expectOne((r) => r.url === '/api/dentists');
    expect(call.request.params.keys()).toEqual([]);
    call.flush([]);
  });

  it('can include inactive dentists', () => {
    api.list(true).subscribe();

    const call = backend.expectOne((r) => r.url === '/api/dentists');
    expect(call.request.params.get('includeInactive')).toBe('true');
    call.flush([]);
  });

  it('gets a dentist', () => {
    api.get('d-1').subscribe();

    const call = backend.expectOne('/api/dentists/d-1');
    expect(call.request.method).toBe('GET');
    call.flush({});
  });

  it('registers and updates a dentist', () => {
    const data = {
      firstName: 'Valeria',
      lastName: 'Ruiz',
      licenseNumber: 'MSP-9',
      specialty: null,
    };
    api.register(request).subscribe();
    api.update('d-1', data).subscribe();

    const register = backend.expectOne((r) => r.method === 'POST' && r.url === '/api/dentists');
    expect(register.request.body).toEqual(request);
    register.flush({});
    const update = backend.expectOne('/api/dentists/d-1');
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(data);
    update.flush({});
  });

  it('replaces the weekly schedule', () => {
    const hours = [{ day: 'Monday', start: '08:00', end: '12:00' }] as const;
    api.setSchedule('d-1', hours).subscribe();

    const call = backend.expectOne('/api/dentists/d-1/schedule');
    expect(call.request.method).toBe('PUT');
    expect(call.request.body).toEqual(hours);
    call.flush({});
  });

  it.each(['activate', 'deactivate'] as const)('can %s a dentist', (action) => {
    api[action]('d-1').subscribe();

    const call = backend.expectOne(`/api/dentists/d-1/${action}`);
    expect(call.request.method).toBe('POST');
    call.flush(null, { status: 204, statusText: 'No Content' });
  });
});
