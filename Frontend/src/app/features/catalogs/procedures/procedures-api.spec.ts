import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ProcedureRequest } from './procedure.models';
import { ProceduresApi } from './procedures-api';

describe('ProceduresApi', () => {
  let api: ProceduresApi;
  let backend: HttpTestingController;
  const request: ProcedureRequest = {
    name: 'Limpieza',
    description: null,
    durationMinutes: 45,
    basePrice: 25,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ProceduresApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('lists the active procedures by default', () => {
    api.list().subscribe();

    const call = backend.expectOne((r) => r.url === '/api/procedures');
    expect(call.request.params.keys()).toEqual([]);
    call.flush([]);
  });

  it('can include inactive procedures', () => {
    api.list(true).subscribe();

    const call = backend.expectOne((r) => r.url === '/api/procedures');
    expect(call.request.params.get('includeInactive')).toBe('true');
    call.flush([]);
  });

  it('creates and updates a procedure', () => {
    api.create(request).subscribe();
    api.update('p-1', request).subscribe();

    const create = backend.expectOne((r) => r.method === 'POST' && r.url === '/api/procedures');
    expect(create.request.body).toEqual(request);
    create.flush({});
    const update = backend.expectOne('/api/procedures/p-1');
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(request);
    update.flush({});
  });

  it.each(['activate', 'deactivate'] as const)('can %s a procedure', (action) => {
    api[action]('p-1').subscribe();

    const call = backend.expectOne(`/api/procedures/p-1/${action}`);
    expect(call.request.method).toBe('POST');
    call.flush(null, { status: 204, statusText: 'No Content' });
  });
});
