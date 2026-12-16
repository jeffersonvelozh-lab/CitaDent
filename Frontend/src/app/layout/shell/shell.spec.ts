import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Role } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { fakeSession, storeSession } from '../../core/auth/auth.testing';
import { Shell } from './shell';

@Component({ template: 'page' })
class Page {}

describe('Shell', () => {
  const open = async (role: Role, name = 'María José Pérez') => {
    sessionStorage.clear();
    storeSession(fakeSession(role, { name }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: Page },
          { path: '', component: Shell, children: [{ path: '**', component: Page }] },
        ]),
      ],
    });
    return RouterTestingHarness.create('/agenda');
  };
  const render = async (role: Role) => (await open(role)).fixture.nativeElement as HTMLElement;

  const navLabels = (element: HTMLElement) =>
    Array.from(element.querySelectorAll('nav a'), (link) => link.textContent?.trim());

  it('shows who is signed in and their role', async () => {
    const element = await render('Reception');

    expect(element.querySelector('.user-name')?.textContent).toContain('María José Pérez');
    expect(element.querySelector('.user-role')?.textContent).toContain('Recepción');
  });

  it('shows the Users link only to Admin', async () => {
    expect(navLabels(await render('Admin'))).toEqual([
      'Agenda',
      'Pacientes',
      'Catálogos',
      'Usuarios',
    ]);
    TestBed.resetTestingModule();
    expect(navLabels(await render('Reception'))).toEqual(['Agenda', 'Pacientes', 'Catálogos']);
    TestBed.resetTestingModule();
    expect(navLabels(await render('Dentist'))).toEqual(['Agenda', 'Pacientes', 'Catálogos']);
  });

  it('logs out and goes to the login', async () => {
    const harness = await open('Dentist');

    harness.fixture.nativeElement.querySelector('.logout').click();
    await harness.fixture.whenStable();

    expect(TestBed.inject(AuthService).session()).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
