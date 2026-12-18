import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';

import { provideNoMaterialAnimations } from '../../../testing/material.testing';
import { User } from '../user.models';
import { openPasswordDialog, PasswordDialogData } from './password-dialog';

const lucia: User = {
  id: 'u-1',
  email: 'lucia.andrade@citadent.test',
  fullName: 'Lucía Andrade',
  role: 'Reception',
  isActive: true,
};

describe('PasswordDialog', () => {
  let backend: HttpTestingController;
  let result: boolean | undefined | 'open';

  const open = async (data: PasswordDialogData = { user: lucia }) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoMaterialAnimations()],
    });
    backend = TestBed.inject(HttpTestingController);
    result = 'open';
    openPasswordDialog(TestBed.inject(MatDialog), data).subscribe((value) => (result = value));
    await settle();
  };

  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();
  };
  const container = () => document.querySelector('mat-dialog-container')!;
  const password = () =>
    container().querySelector<HTMLInputElement>('[formcontrolname="password"]')!;
  const type = async (value: string) => {
    password().value = value;
    password().dispatchEvent(new Event('input'));
    password().dispatchEvent(new Event('blur'));
    await settle();
  };
  const submit = async () => {
    container().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const error = () =>
    password().closest('mat-form-field')?.querySelector('mat-error')?.textContent?.trim();

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    backend.verify();
  });

  it('names the account and warns that the old password stops working', async () => {
    await open();

    expect(container().textContent).toContain('Lucía Andrade · lucia.andrade@citadent.test');
    expect(container().textContent).toContain(
      'La contraseña anterior deja de funcionar en este momento.',
    );
  });

  it.each([
    ['', 'Ingresa la contraseña nueva.'],
    ['corta', 'La contraseña debe tener al menos 12 caracteres.'],
  ])('rejects %j', async (value, message) => {
    await open();
    await type(value);

    await submit();
    await settle();

    expect(error()).toBe(message);
    expect(document.activeElement).toBe(password());
    backend.expectNone('/api/users/u-1/password');
    expect(result).toBe('open');
  });

  it('sends the password as typed and closes', async () => {
    await open();
    await type(' otra clave larga ');

    await submit();

    const request = backend.expectOne('/api/users/u-1/password');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ password: ' otra clave larga ' });
    request.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    expect(result).toBe(true);
  });

  it('shows an API error in Spanish and stays open', async () => {
    await open();
    await type('otra clave larga');

    await submit();
    backend
      .expectOne('/api/users/u-1/password')
      .flush({ code: 'NOT-FOUND' }, { status: 404, statusText: 'Not Found' });
    await settle();

    expect(container().querySelector('[role="alert"]')?.textContent).toContain(
      'El usuario no existe o ya no está disponible.',
    );
    expect(result).toBe('open');
  });
});
