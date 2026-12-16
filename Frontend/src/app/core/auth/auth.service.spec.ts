import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { LoginResponse, Session } from './auth.models';
import { AuthService, SESSION_STORAGE_KEY } from './auth.service';
import { fakeSession, fakeToken, storeSession } from './auth.testing';

describe('AuthService', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  const createService = () => TestBed.inject(AuthService);

  it('logs in, keeps the session and reads the user id, name and email from the token', () => {
    const service = createService();
    const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
    const response: LoginResponse = {
      accessToken: fakeToken({
        sub: 'u-7',
        name: 'Andrés Núñez',
        email: 'andres@citadent.test',
        role: 'Dentist',
      }),
      tokenType: 'Bearer',
      expiresAt,
      role: 'Dentist',
    };
    let result: Session | undefined;

    service
      .login({ email: 'andres@citadent.test', password: 'secret' })
      .subscribe((s) => (result = s));
    const request = TestBed.inject(HttpTestingController).expectOne('/api/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'andres@citadent.test', password: 'secret' });
    request.flush(response);

    expect(result).toEqual({
      accessToken: response.accessToken,
      expiresAt,
      role: 'Dentist',
      userId: 'u-7',
      name: 'Andrés Núñez',
      email: 'andres@citadent.test',
    });
    expect(service.session()).toEqual(result);
    expect(service.isAuthenticated()).toBe(true);
    expect(JSON.parse(sessionStorage.getItem(SESSION_STORAGE_KEY)!)).toEqual(result);
  });

  it('uses the typed email when the token cannot be read', () => {
    const service = createService();
    let result: Session | undefined;

    service
      .login({ email: 'ana@citadent.test', password: 'secret' })
      .subscribe((s) => (result = s));
    TestBed.inject(HttpTestingController)
      .expectOne('/api/auth/login')
      .flush({
        accessToken: 'not-a-jwt',
        tokenType: 'Bearer',
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        role: 'Reception',
      });

    expect(result?.name).toBe('');
    expect(result?.userId).toBe('');
    expect(result?.email).toBe('ana@citadent.test');
  });

  it('does not keep a session when the login fails', () => {
    const service = createService();

    service
      .login({ email: 'ana@citadent.test', password: 'wrong' })
      .subscribe({ error: () => undefined });
    TestBed.inject(HttpTestingController)
      .expectOne('/api/auth/login')
      .flush({ code: 'AUTH-INVALID-CREDENTIALS' }, { status: 401, statusText: 'Unauthorized' });

    expect(service.session()).toBeNull();
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('restores a stored session that has not expired', () => {
    const session = fakeSession('Admin');
    storeSession(session);

    const service = createService();

    expect(service.session()).toEqual(session);
    expect(service.hasRole('Admin')).toBe(true);
    expect(service.hasRole('Reception', 'Dentist')).toBe(false);
  });

  it('discards an expired stored session', () => {
    storeSession(fakeSession('Admin', { expiresAt: new Date(Date.now() - 1000).toISOString() }));

    const service = createService();

    expect(service.session()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it.each([
    ['broken JSON', '{not json'],
    ['an unknown role', JSON.stringify({ ...fakeSession(), role: 'Root' })],
    ['a missing token', JSON.stringify({ ...fakeSession(), accessToken: undefined })],
    // Stored before the session had a user id.
    ['no user id', JSON.stringify({ ...fakeSession(), userId: undefined })],
  ])('discards a stored session with %s', (_case, stored) => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, stored);

    expect(createService().session()).toBeNull();
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });

  it('closes a session that expires while the app is open', () => {
    vi.useFakeTimers();
    try {
      storeSession(
        fakeSession('Reception', { expiresAt: new Date(Date.now() + 60_000).toISOString() }),
      );
      const service = createService();
      expect(service.isAuthenticated()).toBe(true);

      vi.advanceTimersByTime(60_000);

      expect(service.isAuthenticated()).toBe(false);
      expect(service.session()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('logs out and forgets the session', () => {
    storeSession(fakeSession());
    const service = createService();

    service.logout();

    expect(service.session()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });
});
