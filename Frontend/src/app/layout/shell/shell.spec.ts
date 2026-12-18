import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Role } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { fakeSession, storeSession } from '../../core/auth/auth.testing';
import {
  HasUnsavedChanges,
  unsavedChangesGuard,
} from '../../shared/unsaved-changes/unsaved-changes.guard';
import { provideNoMaterialAnimations } from '../../testing/material.testing';
import { Shell } from './shell';

@Component({ template: 'page' })
class Page {}

@Component({ template: '<h1>Título de la página</h1><p>contenido</p>' })
class HeadingPage {}

@Component({ template: '<h1>Formulario</h1>' })
class DirtyFormPage implements HasUnsavedChanges {
  hasUnsavedChanges(): boolean {
    return true;
  }
}

describe('Shell', () => {
  const open = async (role: Role, name = 'María José Pérez') => {
    sessionStorage.clear();
    storeSession(fakeSession(role, { name }));
    TestBed.configureTestingModule({
      providers: [
        provideNoMaterialAnimations(),
        provideRouter([
          { path: 'login', component: Page },
          {
            path: '',
            component: Shell,
            children: [
              { path: 'form', component: DirtyFormPage, canDeactivate: [unsavedChangesGuard] },
              { path: '**', component: HeadingPage },
            ],
          },
        ]),
      ],
    });
    return RouterTestingHarness.create('/agenda');
  };
  const render = async (role: Role) => (await open(role)).fixture.nativeElement as HTMLElement;

  const navLabels = (element: HTMLElement) =>
    Array.from(element.querySelectorAll('nav a'), (link) => link.textContent?.trim());

  afterEach(() => TestBed.inject(MatDialog).closeAll());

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
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/login'));

    expect(TestBed.inject(AuthService).session()).toBeNull();
  });

  it('stays signed in when a form with unsaved changes keeps the user on it', async () => {
    const harness = await open('Reception');
    await harness.navigateByUrl('/form');

    harness.fixture.nativeElement.querySelector('.logout').click();
    await vi.waitFor(
      () =>
        expect(document.querySelector('mat-dialog-container h2')?.textContent).toContain(
          'Cambios sin guardar',
        ),
      { timeout: 3000 },
    );
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'))
      .find((button) => button.textContent?.trim() === 'Seguir editando')!
      .click();
    await vi.waitFor(() => expect(document.querySelector('mat-dialog-container')).toBeNull());
    await harness.fixture.whenStable();

    expect(TestBed.inject(AuthService).session()).not.toBeNull();
    expect(TestBed.inject(Router).url).toBe('/form');
  });

  it('moves the focus to the heading of a new page', async () => {
    const harness = await open('Reception');

    await harness.navigateByUrl('/pacientes');
    await harness.fixture.whenStable();

    const heading = document.activeElement as HTMLElement;
    expect(heading.tagName).toBe('H1');
    expect(heading.textContent).toBe('Título de la página');
    expect(heading.getAttribute('tabindex')).toBe('-1');
  });

  it('keeps the focus when only the query string changes', async () => {
    const harness = await open('Reception');
    const logout = harness.fixture.nativeElement.querySelector('.logout') as HTMLButtonElement;
    logout.focus();

    await harness.navigateByUrl('/agenda?fecha=2030-12-04');
    await harness.fixture.whenStable();

    expect(document.activeElement).toBe(logout);
  });

  it('leaves the focus alone on the first page', async () => {
    await open('Reception');

    expect(document.activeElement).toBe(document.body);
  });
});
