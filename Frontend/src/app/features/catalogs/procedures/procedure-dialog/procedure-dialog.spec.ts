import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';

import { provideNoMaterialAnimations } from '../../../../testing/material.testing';
import { Procedure } from '../procedure.models';
import { openProcedureDialog } from './procedure-dialog';

const cleaning: Procedure = {
  id: 'p-1',
  name: 'Limpieza',
  description: 'Profilaxis completa',
  durationMinutes: 45,
  basePrice: 25,
  isActive: true,
};

describe('ProcedureDialog', () => {
  let backend: HttpTestingController;
  let result: Procedure | undefined | 'open';

  const open = async (procedure: Procedure | null) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoMaterialAnimations()],
    });
    backend = TestBed.inject(HttpTestingController);
    result = 'open';
    openProcedureDialog(TestBed.inject(MatDialog), procedure).subscribe(
      (value) => (result = value),
    );
    await settle();
  };

  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();
  };
  const container = () => document.querySelector('mat-dialog-container')!;
  const field = (name: string) =>
    container().querySelector<HTMLInputElement>(`[formcontrolname="${name}"]`)!;
  const type = async (name: string, value: string) => {
    field(name).value = value;
    field(name).dispatchEvent(new Event('input'));
    field(name).dispatchEvent(new Event('blur'));
    await settle();
  };
  const submit = async () => {
    container().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const errorOf = (name: string) =>
    field(name).closest('mat-form-field')?.querySelector('mat-error')?.textContent?.trim();

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    backend.verify();
  });

  it('asks for the required fields', async () => {
    await open(null);
    expect(container().querySelector('h2')?.textContent).toContain('Nuevo procedimiento');

    await submit();

    expect(errorOf('name')).toBe('Ingresa el nombre.');
    expect(errorOf('durationMinutes')).toBe('Ingresa la duración.');
    expect(errorOf('basePrice')).toBe('Ingresa el precio.');
    backend.expectNone('/api/procedures');
    expect(result).toBe('open');
  });

  it.each([
    ['0', 'La duración debe ser mayor a cero.'],
    ['1441', 'La duración no puede pasar de 1440 minutos.'],
    ['30.5', 'Usa minutos enteros.'],
  ])('rejects a duration of %s (RN-16)', async (value, message) => {
    await open(null);

    await type('durationMinutes', value);

    expect(errorOf('durationMinutes')).toBe(message);
  });

  it.each([
    ['-1', 'El precio no puede ser negativo.'],
    ['10.005', 'Usa como máximo dos decimales.'],
  ])('rejects a price of %s (RN-16)', async (value, message) => {
    await open(null);

    await type('basePrice', value);

    expect(errorOf('basePrice')).toBe(message);
  });

  it('creates a procedure and closes with it', async () => {
    await open(null);
    await type('name', '  Resina simple ');
    await type('durationMinutes', '30');
    await type('basePrice', '0');

    await submit();
    const request = backend.expectOne('/api/procedures');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Resina simple',
      description: null,
      durationMinutes: 30,
      basePrice: 0,
    });
    const saved = { ...cleaning, id: 'p-2', name: 'Resina simple' };
    request.flush(saved);
    await settle();

    expect(result).toEqual(saved);
  });

  it('edits a procedure', async () => {
    await open(cleaning);
    expect(container().querySelector('h2')?.textContent).toContain('Editar procedimiento');
    expect(field('name').value).toBe('Limpieza');
    expect(field('basePrice').value).toBe('25');

    await type('basePrice', '27.5');
    await submit();

    const request = backend.expectOne('/api/procedures/p-1');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      name: 'Limpieza',
      description: 'Profilaxis completa',
      durationMinutes: 45,
      basePrice: 27.5,
    });
    request.flush({ ...cleaning, basePrice: 27.5 });
    await settle();
    expect(result).toEqual({ ...cleaning, basePrice: 27.5 });
  });

  it('stays open and marks the name when it is taken', async () => {
    await open(cleaning);

    await submit();
    backend
      .expectOne('/api/procedures/p-1')
      .flush({ code: 'DUPLICATE' }, { status: 409, statusText: 'Conflict' });
    await settle();

    expect(container().querySelector('[role="alert"]')?.textContent).toContain(
      'Ya existe un procedimiento con ese nombre.',
    );
    expect(errorOf('name')).toBe('Ya existe un procedimiento con ese nombre.');
    expect(result).toBe('open');
  });

  it('closes without a result when cancelled', async () => {
    await open(cleaning);

    Array.from(container().querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'Cancelar')!
      .click();
    await settle();

    expect(result).toBeUndefined();
  });
});
