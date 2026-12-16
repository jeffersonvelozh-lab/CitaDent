import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';

import { provideNoMaterialAnimations } from '../../../../testing/material.testing';
import { Chair } from '../chair.models';
import { openChairDialog } from './chair-dialog';

const chairOne: Chair = { id: 'c-1', name: 'Sillón 1', isActive: true };

describe('ChairDialog', () => {
  let backend: HttpTestingController;
  let result: Chair | undefined | 'open';

  const open = async (chair: Chair | null) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoMaterialAnimations()],
    });
    backend = TestBed.inject(HttpTestingController);
    result = 'open';
    openChairDialog(TestBed.inject(MatDialog), chair).subscribe((value) => (result = value));
    await settle();
  };

  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();
  };
  const container = () => document.querySelector('mat-dialog-container')!;
  const nameField = () => container().querySelector<HTMLInputElement>('[formcontrolname="name"]')!;
  const typeName = async (value: string) => {
    nameField().value = value;
    nameField().dispatchEvent(new Event('input'));
    nameField().dispatchEvent(new Event('blur'));
    await settle();
  };
  const submit = async () => {
    container().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const nameError = () =>
    nameField().closest('mat-form-field')?.querySelector('mat-error')?.textContent?.trim();

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    backend.verify();
  });

  it.each([[''], ['   ']])('asks for a name when it is %j', async (value) => {
    await open(null);
    expect(container().querySelector('h2')?.textContent).toContain('Nuevo sillón');

    await typeName(value);
    await submit();

    expect(nameError()).toBe('Ingresa el nombre.');
    backend.expectNone('/api/chairs');
    expect(result).toBe('open');
  });

  it('limits the name to 50 characters', async () => {
    await open(null);

    expect(nameField().maxLength).toBe(50);
  });

  it('creates a chair with the trimmed name and closes with it', async () => {
    await open(null);
    await typeName('  Sillón 3 ');

    await submit();
    const request = backend.expectOne('/api/chairs');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ name: 'Sillón 3' });
    const saved: Chair = { id: 'c-3', name: 'Sillón 3', isActive: true };
    request.flush(saved);
    await settle();

    expect(result).toEqual(saved);
  });

  it('renames a chair', async () => {
    await open(chairOne);
    expect(container().querySelector('h2')?.textContent).toContain('Renombrar sillón');
    expect(nameField().value).toBe('Sillón 1');

    await typeName('Sillón A');
    await submit();

    const request = backend.expectOne('/api/chairs/c-1');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ name: 'Sillón A' });
    request.flush({ ...chairOne, name: 'Sillón A' });
    await settle();
    expect(result).toEqual({ ...chairOne, name: 'Sillón A' });
  });

  it('stays open and marks the name when it is taken', async () => {
    await open(null);
    await typeName('sillón 1');

    await submit();
    backend
      .expectOne('/api/chairs')
      .flush({ code: 'DUPLICATE' }, { status: 409, statusText: 'Conflict' });
    await settle();

    expect(container().querySelector('[role="alert"]')?.textContent).toContain(
      'Ya existe un sillón con ese nombre.',
    );
    expect(nameError()).toBe('Ya existe un sillón con ese nombre.');
    expect(result).toBe('open');
  });

  it('closes without a result when cancelled', async () => {
    await open(chairOne);

    Array.from(container().querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'Cancelar')!
      .click();
    await settle();

    expect(result).toBeUndefined();
  });
});
