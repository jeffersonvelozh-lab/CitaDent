import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AppointmentsApi } from './appointments-api';

describe('AppointmentsApi', () => {
  let api: AppointmentsApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AppointmentsApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('lists the agenda of every dentist for some days', () => {
    api.list('2026-12-14', '2026-12-20').subscribe();

    const call = backend.expectOne((r) => r.url === '/api/appointments');
    expect(call.request.method).toBe('GET');
    expect(call.request.params.get('from')).toBe('2026-12-14');
    expect(call.request.params.get('to')).toBe('2026-12-20');
    expect(call.request.params.has('dentistId')).toBe(false);
    call.flush([]);
  });

  it('can list the agenda of one dentist', () => {
    api.list('2026-12-16', '2026-12-16', 'd-1').subscribe();

    const call = backend.expectOne((r) => r.url === '/api/appointments');
    expect(call.request.params.get('dentistId')).toBe('d-1');
    call.flush([]);
  });
});
