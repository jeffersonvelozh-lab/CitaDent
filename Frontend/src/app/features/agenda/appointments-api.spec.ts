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

  it('asks for the free times of a dentist for a procedure on a day', () => {
    api.availability('d-1', 'pr-1', '2026-12-16').subscribe();

    const call = backend.expectOne((r) => r.url === '/api/appointments/availability');
    expect(call.request.method).toBe('GET');
    expect(call.request.params.get('dentistId')).toBe('d-1');
    expect(call.request.params.get('procedureId')).toBe('pr-1');
    expect(call.request.params.get('day')).toBe('2026-12-16');
    call.flush([]);
  });

  it('books an appointment', () => {
    const request = {
      patientId: 'p-1',
      dentistId: 'd-1',
      chairId: 'c-1',
      procedureId: 'pr-1',
      startsAt: '2026-12-16T13:00:00Z',
    };
    api.schedule(request).subscribe();

    const call = backend.expectOne('/api/appointments');
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual(request);
    call.flush({});
  });

  it('cancels an appointment with a reason', () => {
    api.cancel('a-1', 'Viaje').subscribe();

    const call = backend.expectOne('/api/appointments/a-1/cancel');
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual({ reason: 'Viaje' });
    call.flush({});
  });

  it.each([
    ['complete', '/api/appointments/a-1/complete'],
    ['markNoShow', '/api/appointments/a-1/no-show'],
  ] as const)('%s posts to %s', (method, url) => {
    api[method]('a-1').subscribe();

    const call = backend.expectOne(url);
    expect(call.request.method).toBe('POST');
    call.flush({});
  });
});
