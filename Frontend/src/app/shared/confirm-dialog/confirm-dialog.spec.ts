import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';

import { provideNoMaterialAnimations } from '../../testing/material.testing';
import { confirmAction } from './confirm-dialog';

describe('confirmAction', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideNoMaterialAnimations()] }));

  const open = () => {
    let result: boolean | undefined;
    confirmAction(TestBed.inject(MatDialog), {
      title: 'Desactivar paciente',
      message: '¿Seguro?',
      confirmText: 'Desactivar',
    }).subscribe((value) => (result = value));
    return () => result;
  };

  const buttons = () =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'));
  const close = async (label: string) => {
    buttons()
      .find((button) => button.textContent?.trim() === label)!
      .click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };

  afterEach(() => TestBed.inject(MatDialog).closeAll());

  it('shows the title, the message and both buttons', () => {
    open();
    TestBed.tick();

    const dialog = document.querySelector('mat-dialog-container')!;
    expect(dialog.querySelector('h2')?.textContent).toContain('Desactivar paciente');
    expect(dialog.textContent).toContain('¿Seguro?');
    expect(buttons().map((b) => b.textContent?.trim())).toEqual(['Cancelar', 'Desactivar']);
  });

  it('answers true when confirmed', async () => {
    const result = open();
    TestBed.tick();

    await close('Desactivar');

    expect(result()).toBe(true);
  });

  it('answers false when cancelled', async () => {
    const result = open();
    TestBed.tick();

    await close('Cancelar');

    expect(result()).toBe(false);
  });
});
