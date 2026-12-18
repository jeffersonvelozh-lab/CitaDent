import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AuthService } from '../../core/auth/auth.service';
import { fakeSession, storeSession } from '../../core/auth/auth.testing';
import { provideNoMaterialAnimations } from '../../testing/material.testing';
import { HasUnsavedChanges, unsavedChangesGuard } from './unsaved-changes.guard';

@Component({ template: 'form' })
class FormPage implements HasUnsavedChanges {
  static dirty = false;
  hasUnsavedChanges(): boolean {
    return FormPage.dirty;
  }
}

@Component({ template: 'other' })
class OtherPage {}

describe('unsavedChangesGuard', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    storeSession(fakeSession('Reception'));
    FormPage.dirty = false;
    TestBed.configureTestingModule({
      providers: [
        provideNoMaterialAnimations(),
        provideRouter([
          { path: 'form', component: FormPage, canDeactivate: [unsavedChangesGuard] },
          { path: 'other', component: OtherPage },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/form');
  });

  afterEach(() => TestBed.inject(MatDialog).closeAll());

  const router = () => TestBed.inject(Router);
  const dialogButtons = () =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'));

  /** Starts leaving the form and answers the dialog with the button that has this label. */
  const leaveAnswering = async (label: string) => {
    const navigation = router().navigateByUrl('/other');
    await vi.waitFor(() => expect(dialogButtons().length).toBe(2));
    dialogButtons()
      .find((button) => button.textContent?.trim() === label)!
      .click();
    return navigation;
  };

  it('lets the user leave a form without changes, without asking', async () => {
    expect(await router().navigateByUrl('/other')).toBe(true);
    expect(dialogButtons()).toEqual([]);
  });

  it('asks before leaving a form with changes, and staying is the first option', async () => {
    FormPage.dirty = true;
    void router().navigateByUrl('/other');

    await vi.waitFor(
      () =>
        expect(document.querySelector('mat-dialog-container h2')?.textContent).toContain(
          'Cambios sin guardar',
        ),
      { timeout: 3000 },
    );
    expect(dialogButtons().map((button) => button.textContent?.trim())).toEqual([
      'Seguir editando',
      'Salir sin guardar',
    ]);
  });

  it('keeps the user on the form when they choose to keep editing', async () => {
    FormPage.dirty = true;

    expect(await leaveAnswering('Seguir editando')).toBe(false);
    expect(router().url).toBe('/form');
  });

  it('leaves the form when they choose to discard the changes', async () => {
    FormPage.dirty = true;

    expect(await leaveAnswering('Salir sin guardar')).toBe(true);
    expect(router().url).toBe('/other');
  });

  it('does not ask when the session is gone, so an expired session reaches the login', async () => {
    FormPage.dirty = true;
    TestBed.inject(AuthService).logout();

    expect(await router().navigateByUrl('/other')).toBe(true);
    expect(dialogButtons()).toEqual([]);
  });
});
