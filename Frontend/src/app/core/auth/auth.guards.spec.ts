import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { authGuard, guestGuard, LOGOUT_NAVIGATION, roleGuard } from './auth.guards';
import { fakeSession, storeSession } from './auth.testing';

@Component({ template: 'page' })
class Page {}

describe('auth guards', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: Page, canActivate: [guestGuard] },
          {
            path: '',
            canActivateChild: [authGuard],
            children: [
              { path: 'agenda', component: Page },
              { path: 'usuarios', component: Page, canActivate: [roleGuard('Admin')] },
            ],
          },
        ]),
      ],
    });
  });

  const navigateTo = async (url: string) => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return TestBed.inject(Router).url;
  };

  it('sends a visitor without a session to the login, remembering the page', async () => {
    expect(await navigateTo('/agenda?day=2030-12-04')).toBe(
      '/login?returnUrl=%2Fagenda%3Fday%3D2030-12-04',
    );
  });

  it('lets a signed-in user in', async () => {
    storeSession(fakeSession('Dentist'));

    expect(await navigateTo('/agenda')).toBe('/agenda');
  });

  it('treats an expired session as no session', async () => {
    storeSession(fakeSession('Admin', { expiresAt: new Date(Date.now() - 1000).toISOString() }));

    expect(await navigateTo('/usuarios')).toBe('/login?returnUrl=%2Fusuarios');
  });

  it('lets the allowed role in', async () => {
    storeSession(fakeSession('Admin'));

    expect(await navigateTo('/usuarios')).toBe('/usuarios');
  });

  it.each(['Reception', 'Dentist'] as const)('sends %s away from an Admin page', async (role) => {
    storeSession(fakeSession(role));

    expect(await navigateTo('/usuarios')).toBe('/agenda');
  });

  it('sends a signed-in user away from the login', async () => {
    storeSession(fakeSession());

    expect(await navigateTo('/login')).toBe('/agenda');
  });

  it('shows the login to a visitor', async () => {
    expect(await navigateTo('/login')).toBe('/login');
  });

  it('lets a signed-in user reach the login while logging out', async () => {
    storeSession(fakeSession());
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/agenda');

    await TestBed.inject(Router).navigateByUrl('/login', { info: LOGOUT_NAVIGATION });

    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
