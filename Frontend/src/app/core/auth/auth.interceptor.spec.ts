import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { fakeSession, storeSession } from './auth.testing';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  const setUp = () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  };

  beforeEach(() => sessionStorage.clear());
  afterEach(() => backend.verify());

  it('adds the token to calls to the API', () => {
    const session = fakeSession();
    storeSession(session);
    setUp();

    http.get('/api/patients').subscribe();

    const request = backend.expectOne('/api/patients');
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${session.accessToken}`);
    request.flush([]);
  });

  it('sends no token without a session', () => {
    setUp();

    http.get('/api/procedures').subscribe();

    const request = backend.expectOne('/api/procedures');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush([]);
  });

  it.each(['https://example.com/api/patients', '/apiary', 'assets/config.json'])(
    'never sends the token outside the API: %s',
    (url) => {
      storeSession(fakeSession());
      setUp();

      http.get(url).subscribe();

      const request = backend.expectOne(url);
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush({});
    },
  );

  it('closes the session and goes to the login when the API answers 401', async () => {
    storeSession(fakeSession());
    setUp();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    let failedWith: number | undefined;

    http.get('/api/patients').subscribe({ error: (error) => (failedWith = error.status) });
    backend.expectOne('/api/patients').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(failedWith).toBe(401);
    expect(TestBed.inject(AuthService).session()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: router.url } });
  });

  it('leaves a failed login to the login page', () => {
    setUp();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');

    http.post('/api/auth/login', {}).subscribe({ error: () => undefined });
    backend.expectOne('/api/auth/login').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the session on other errors, such as 403', () => {
    storeSession(fakeSession());
    setUp();

    http.post('/api/users', {}).subscribe({ error: () => undefined });
    backend.expectOne('/api/users').flush(null, { status: 403, statusText: 'Forbidden' });

    expect(TestBed.inject(AuthService).session()).not.toBeNull();
  });
});
