import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';

import { provideNoMaterialAnimations } from '../../../testing/material.testing';
import { User } from '../user.models';
import { openUserDialog, UserDialogData } from './user-dialog';

const lucia: User = {
  id: 'u-1',
  email: 'lucia.andrade@citadent.test',
  fullName: 'Lucía Andrade',
  role: 'Reception',
  isActive: true,
};

describe('UserDialog', () => {
  let backend: HttpTestingController;
  let result: User | undefined | 'open';

  const open = async (data: UserDialogData) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoMaterialAnimations()],
    });
    backend = TestBed.inject(HttpTestingController);
    result = 'open';
    openUserDialog(TestBed.inject(MatDialog), data).subscribe((value) => (result = value));
    await settle();
  };

  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();
  };
  const container = () => document.querySelector('mat-dialog-container')!;
  const input = (name: string) =>
    container().querySelector<HTMLInputElement>(`[formcontrolname="${name}"]`)!;
  const type = async (name: string, value: string) => {
    input(name).value = value;
    input(name).dispatchEvent(new Event('input'));
    input(name).dispatchEvent(new Event('blur'));
    await settle();
  };
  const submit = async () => {
    container().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const fieldOf = (name: string) => input(name).closest('mat-form-field')!;
  const errorOf = (name: string) => fieldOf(name).querySelector('mat-error')?.textContent?.trim();
  const fillNew = async () => {
    await type('fullName', '  Lucía Andrade ');
    await type('email', ' Lucia.Andrade@CitaDent.test ');
    await type('password', ' una clave larga ');
  };

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    backend.verify();
  });

  describe('creating', () => {
    it('asks for every field and moves the focus to the first one', async () => {
      await open({ user: null });
      expect(container().querySelector('h2')?.textContent).toContain('Nuevo usuario');

      await submit();
      await settle();

      expect(errorOf('fullName')).toBe('Ingresa el nombre completo.');
      expect(errorOf('email')).toBe('Ingresa el correo.');
      expect(errorOf('password')).toBe('Ingresa la contraseña.');
      expect(document.activeElement).toBe(input('fullName'));
      backend.expectNone('/api/users');
      expect(result).toBe('open');
    });

    it('rejects an email the backend would reject and a short password', async () => {
      await open({ user: null });
      await type('fullName', 'Lucía Andrade');
      await type('email', 'lucia@clinica');
      await type('password', 'corta');

      await submit();
      await settle();

      expect(errorOf('email')).toBe('Ingresa un correo válido, por ejemplo nombre@clinica.ec.');
      expect(errorOf('password')).toBe('La contraseña debe tener al menos 12 caracteres.');
      expect(document.activeElement).toBe(input('email'));
      backend.expectNone('/api/users');
    });

    it('keeps the name and the email within their limits', async () => {
      await open({ user: null });

      expect(input('fullName').maxLength).toBe(160);
      expect(input('email').maxLength).toBe(150);
    });

    it('creates a reception account by default, with the password as typed', async () => {
      await open({ user: null });
      await fillNew();

      await submit();

      const request = backend.expectOne((r) => r.method === 'POST' && r.url === '/api/users');
      expect(request.request.body).toEqual({
        email: 'lucia.andrade@citadent.test',
        fullName: 'Lucía Andrade',
        password: ' una clave larga ',
        role: 'Reception',
      });
      request.flush(lucia);
      await settle();
      expect(result).toEqual(lucia);
    });

    it('can create an admin account', async () => {
      await open({ user: null });
      await fillNew();
      container().querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
      await settle();
      Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
        .find((o) => o.textContent?.trim() === 'Administración')!
        .click();
      await settle();

      await submit();

      const request = backend.expectOne('/api/users');
      expect(request.request.body.role).toBe('Admin');
      request.flush({ ...lucia, role: 'Admin' });
      await settle();
    });

    it('marks the email when it is taken, in Spanish', async () => {
      await open({ user: null });
      await fillNew();

      await submit();
      backend
        .expectOne('/api/users')
        .flush({ code: 'DUPLICATE' }, { status: 409, statusText: 'Conflict' });
      await settle();
      await settle();

      expect(errorOf('email')).toBe('Ya existe un usuario con ese correo.');
      expect(document.activeElement).toBe(input('email'));
      expect(result).toBe('open');
    });
  });

  describe('editing', () => {
    it('shows the account without password or role', async () => {
      await open({ user: lucia });

      expect(container().querySelector('h2')?.textContent).toContain('Editar datos');
      expect(input('fullName').value).toBe('Lucía Andrade');
      expect(input('email').value).toBe('lucia.andrade@citadent.test');
      expect(container().querySelector('[formcontrolname="password"]')).toBeNull();
      expect(container().querySelector('mat-select')).toBeNull();
    });

    it('closes without calling the API when nothing changed', async () => {
      await open({ user: lucia });
      await type('email', ' LUCIA.ANDRADE@citadent.test ');

      await submit();

      backend.expectNone(() => true);
      expect(result).toBeUndefined();
    });

    it('sends only the email when only the email changed', async () => {
      await open({ user: lucia });
      await type('email', 'lucia@citadent.test');

      await submit();

      const request = backend.expectOne('/api/users/u-1/email');
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ email: 'lucia@citadent.test' });
      request.flush({ ...lucia, email: 'lucia@citadent.test' });
      await settle();
      backend.expectNone('/api/users/u-1/full-name');
      expect(result).toEqual({ ...lucia, email: 'lucia@citadent.test' });
    });

    it('sends only the name when only the name changed', async () => {
      await open({ user: lucia });
      await type('fullName', 'Lucía Andrade Mora ');

      await submit();

      backend.expectNone('/api/users/u-1/email');
      const request = backend.expectOne('/api/users/u-1/full-name');
      expect(request.request.body).toEqual({ fullName: 'Lucía Andrade Mora' });
      request.flush({ ...lucia, fullName: 'Lucía Andrade Mora' });
      await settle();
      expect(result).toEqual({ ...lucia, fullName: 'Lucía Andrade Mora' });
    });

    it('sends the email first and then the name', async () => {
      const saved = { ...lucia, email: 'lucia@citadent.test', fullName: 'Lucía Mora' };
      await open({ user: lucia });
      await type('fullName', 'Lucía Mora');
      await type('email', 'lucia@citadent.test');

      await submit();

      backend.expectNone('/api/users/u-1/full-name');
      backend.expectOne('/api/users/u-1/email').flush({ ...lucia, email: saved.email });
      await settle();
      backend.expectOne('/api/users/u-1/full-name').flush(saved);
      await settle();
      expect(result).toEqual(saved);
    });

    it('says the email was saved when the name fails, and retries only the name', async () => {
      await open({ user: lucia });
      await type('fullName', 'Lucía Mora');
      await type('email', 'lucia@citadent.test');

      await submit();
      backend.expectOne('/api/users/u-1/email').flush({ ...lucia, email: 'lucia@citadent.test' });
      await settle();
      backend
        .expectOne('/api/users/u-1/full-name')
        .flush(null, { status: 0, statusText: 'Unknown Error' });
      await settle();

      expect(container().querySelector('[role="alert"]')?.textContent).toContain(
        'El correo se guardó, pero el nombre no. No se pudo conectar con el servidor.',
      );
      expect(result).toBe('open');

      await submit();
      backend.expectNone('/api/users/u-1/email');
      backend
        .expectOne('/api/users/u-1/full-name')
        .flush({ ...lucia, email: 'lucia@citadent.test', fullName: 'Lucía Mora' });
      await settle();
      expect(result).toEqual({ ...lucia, email: 'lucia@citadent.test', fullName: 'Lucía Mora' });
    });

    it('marks the new email when it is taken', async () => {
      await open({ user: lucia });
      await type('email', 'pedro@citadent.test');

      await submit();
      backend
        .expectOne('/api/users/u-1/email')
        .flush({ code: 'DUPLICATE' }, { status: 409, statusText: 'Conflict' });
      await settle();

      expect(errorOf('email')).toBe('Ya existe un usuario con ese correo.');
      expect(container().querySelector('[role="alert"]')?.textContent?.trim()).toBe(
        'Ya existe un usuario con ese correo.',
      );
    });

    it('does not let a dentist name be changed here', async () => {
      await open({ user: { ...lucia, role: 'Dentist', fullName: 'Pedro Mora' } });

      expect(input('fullName').disabled).toBe(true);
      expect(fieldOf('fullName').textContent).toContain(
        'El nombre de un odontólogo se cambia en su ficha de Catálogos.',
      );

      await type('email', 'pedro@citadent.test');
      await submit();
      backend.expectOne('/api/users/u-1/email').flush({ ...lucia, role: 'Dentist' });
      await settle();
      backend.expectNone('/api/users/u-1/full-name');
    });

    it('tells the own account that the new email is for the next sign-in', async () => {
      await open({ user: lucia, isSelf: true });

      expect(fieldOf('email').textContent).toContain(
        'Tu sesión actual sigue abierta; el correo nuevo vale desde el próximo inicio de sesión.',
      );
    });
  });
});
