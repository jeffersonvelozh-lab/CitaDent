import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { UsersApi } from './users-api';

describe('UsersApi', () => {
  let api: UsersApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(UsersApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('lists the active users of every role by default', () => {
    api.list().subscribe();

    const call = backend.expectOne((r) => r.method === 'GET' && r.url === '/api/users');
    expect(call.request.params.keys()).toEqual([]);
    call.flush([]);
  });

  it('filters by role and can include inactive users', () => {
    api.list({ includeInactive: true, role: 'Reception' }).subscribe();

    const call = backend.expectOne((r) => r.url === '/api/users');
    expect(call.request.params.get('includeInactive')).toBe('true');
    expect(call.request.params.get('role')).toBe('Reception');
    call.flush([]);
  });

  it('creates a user', () => {
    const request = {
      email: 'recepcion@citadent.test',
      fullName: 'Lucía Andrade',
      password: 'una clave larga',
      role: 'Reception',
    } as const;
    api.create(request).subscribe();

    const call = backend.expectOne((r) => r.method === 'POST' && r.url === '/api/users');
    expect(call.request.body).toEqual(request);
    call.flush({});
  });

  it.each([
    ['changeEmail', 'email', 'nuevo@citadent.test'],
    ['changeFullName', 'full-name', 'Lucía Andrade'],
    ['resetPassword', 'password', 'otra clave larga'],
    ['changeRole', 'role', 'Admin'],
  ] as const)('%s sends PUT /api/users/{id}/%s', (method, path, value) => {
    (api[method] as (id: string, value: string) => ReturnType<UsersApi['changeEmail']>)(
      'u 1',
      value,
    ).subscribe();

    const call = backend.expectOne(`/api/users/u%201/${path}`);
    expect(call.request.method).toBe('PUT');
    const field = { 'full-name': 'fullName' }[path as string] ?? path;
    expect(call.request.body).toEqual({ [field]: value });
    call.flush({});
  });

  it.each(['activate', 'deactivate'] as const)('can %s a user', (action) => {
    api[action]('u-1').subscribe();

    const call = backend.expectOne(`/api/users/u-1/${action}`);
    expect(call.request.method).toBe('POST');
    call.flush(null, { status: 204, statusText: 'No Content' });
  });
});
