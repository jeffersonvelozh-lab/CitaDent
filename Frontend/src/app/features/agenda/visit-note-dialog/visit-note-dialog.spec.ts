import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';

import { provideNoMaterialAnimations } from '../../../testing/material.testing';
import { ClinicalNote } from '../../patients/clinical-notes/clinical-notes.models';
import { AgendaItem } from '../agenda.models';
import { openVisitNoteDialog } from './visit-note-dialog';

const appointment: AgendaItem = {
  id: 'a-1',
  startsAt: '2026-12-16T13:00:00Z',
  endsAt: '2026-12-16T13:45:00Z',
  status: 'Completed',
  cancelReason: null,
  patientId: 'p-1',
  patientName: 'Ana Pérez',
  dentistId: 'd-1',
  dentistName: 'Valeria Ruiz',
  chairId: 'c-1',
  chairName: 'Sillón 1',
  procedureId: 'pr-1',
  procedureName: 'Limpieza',
};
const saved: ClinicalNote = {
  id: 'n-1',
  patientId: 'p-1',
  dentistId: 'd-1',
  dentistName: 'Valeria Ruiz',
  text: 'Limpieza sin novedades.',
  writtenAt: '2026-12-16T14:00:00Z',
  appointmentId: 'a-1',
  appointmentStartsAt: '2026-12-16T13:00:00Z',
};
const URL = '/api/patients/p-1/clinical-notes';

describe('VisitNoteDialog', () => {
  let backend: HttpTestingController;
  let result: ClinicalNote | undefined | 'open';

  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();
  };
  const open = async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoMaterialAnimations()],
    });
    backend = TestBed.inject(HttpTestingController);
    result = 'open';
    openVisitNoteDialog(TestBed.inject(MatDialog), appointment).subscribe(
      (value) => (result = value),
    );
    await settle();
  };
  const container = () => document.querySelector('app-visit-note-dialog')!;
  const type = async (value: string) => {
    const field = container().querySelector('textarea')!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await settle();
  };
  const submit = async () => {
    container().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const dismiss = async () => {
    container().querySelector<HTMLButtonElement>('.dismiss')!.click();
    await settle();
  };
  const press = async (label: string) => {
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button'))
      .find((button) => button.textContent?.trim() === label)!
      .click();
    await settle();
  };
  const escape = async () => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27 }));
    await settle();
  };
  const clickOutside = async () => {
    document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
    await settle();
  };
  const alert = () => container().querySelector('[role="alert"]')?.textContent?.trim();

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    backend.verify();
  });

  it('shows which visit the note is about', async () => {
    await open();

    const details = container().querySelector('.details')?.textContent?.replace(/\s+/g, ' ');
    expect(details).toContain('Ana Pérez');
    expect(details).toContain('miércoles, 16 de diciembre de 2026, 08:00–08:45');
    expect(details).toContain('Limpieza');
  });

  it('saves the note linked to the appointment and closes with it', async () => {
    await open();

    await type('  Limpieza sin novedades. ');
    await submit();

    const call = backend.expectOne(URL);
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual({ text: 'Limpieza sin novedades.', appointmentId: 'a-1' });
    call.flush(saved, { status: 201, statusText: 'Created' });
    await settle();
    expect(result).toEqual(saved);
  });

  it.each([
    ['', 'Escribe la nota.'],
    ['   ', 'Escribe la nota.'],
    ['a'.repeat(4001), 'Usa como máximo 4000 caracteres.'],
  ])('does not send an invalid text', async (value, message) => {
    await open();

    await type(value);
    await submit();

    expect(container().querySelector('mat-error')?.textContent?.trim()).toBe(message);
    backend.expectNone(URL);
  });

  it('sends only once and cannot be closed while saving', async () => {
    await open();
    await type('Control');

    await submit();
    await submit();
    await escape();

    const buttons = Array.from(container().querySelectorAll<HTMLButtonElement>('button'));
    expect(buttons.map((button) => button.disabled)).toEqual([true, true]);
    expect(result).toBe('open');
    backend.expectOne(URL).flush(saved);
    await settle();
  });

  it('shows an API error in Spanish and keeps the text to retry', async () => {
    await open();
    await type('Control');
    await submit();
    backend.expectOne(URL).flush({ code: 'NOT-FOUND' }, { status: 404, statusText: 'Not Found' });
    await settle();

    expect(alert()).toBe('La cita no existe o ya no está disponible.');
    expect(container().querySelector('textarea')?.value).toBe('Control');

    await submit();
    expect(alert()).toBeUndefined();
    backend.expectOne(URL).flush(saved);
    await settle();
    expect(result).toEqual(saved);
  });

  it.each([
    ['the button', dismiss],
    ['Escape', escape],
    ['a click outside', clickOutside],
  ])('closes at once with %s when nothing was written', async (_, close) => {
    await open();

    await close();

    expect(result).toBeUndefined();
  });

  it('does not lose a written note with Escape or a click outside', async () => {
    await open();
    await type('Control');

    await escape();
    await clickOutside();

    expect(result).toBe('open');
    expect(container().querySelector('textarea')?.value).toBe('Control');
  });

  it('asks before discarding a written note', async () => {
    await open();
    await type('Control');

    await dismiss();
    await press('Seguir escribiendo');
    expect(result).toBe('open');

    await dismiss();
    await press('Descartar');
    expect(result).toBeUndefined();
  });
});
