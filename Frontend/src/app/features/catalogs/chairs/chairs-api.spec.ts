import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ChairsApi } from './chairs-api';

describe('ChairsApi', () => {
  let api: ChairsApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ChairsApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('lists the active chairs by default', () => {
    api.list().subscribe();

    const call = backend.expectOne((r) => r.url === '/api/chairs');
    expect(call.request.params.keys()).toEqual([]);
    call.flush([]);
  });

  it('can include inactive chairs', () => {
    api.list(true).subscribe();

    const call = backend.expectOne((r) => r.url === '/api/chairs');
    expect(call.request.params.get('includeInactive')).toBe('true');
    call.flush([]);
  });

  it('creates and renames a chair', () => {
    api.create({ name: 'Sillón 3' }).subscribe();
    api.rename('c-1', { name: 'Sillón A' }).subscribe();

    const create = backend.expectOne((r) => r.method === 'POST' && r.url === '/api/chairs');
    expect(create.request.body).toEqual({ name: 'Sillón 3' });
    create.flush({});
    const rename = backend.expectOne('/api/chairs/c-1');
    expect(rename.request.method).toBe('PUT');
    expect(rename.request.body).toEqual({ name: 'Sillón A' });
    rename.flush({});
  });

  it.each(['activate', 'deactivate'] as const)('can %s a chair', (action) => {
    api[action]('c-1').subscribe();

    const call = backend.expectOne(`/api/chairs/c-1/${action}`);
    expect(call.request.method).toBe('POST');
    call.flush(null, { status: 204, statusText: 'No Content' });
  });
});
