import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Role } from '../../../../core/auth/auth.models';
import { fakeSession, storeSession } from '../../../../core/auth/auth.testing';
import { ageOn, clinicToday } from '../../../../core/time/clinic-date';
import { provideNoMaterialAnimations } from '../../../../testing/material.testing';
import { Patient } from '../../patient.models';
import { ClinicalNote } from '../clinical-notes.models';
import { ClinicalNotesPage } from './clinical-notes-page';

const patient: Patient = {
  id: 'p-1',
  documentType: 'Cedula',
  documentNumber: '1710034065',
  firstName: 'Ana Lucía',
  lastName: 'Pérez',
  birthDate: '1990-05-20',
  phone: null,
  email: null,
  address: null,
  guardianName: null,
  guardianPhone: null,
  isActive: true,
};

const loose: ClinicalNote = {
  id: 'n-2',
  patientId: 'p-1',
  dentistId: 'd-2',
  dentistName: 'Andrés Vega',
  text: 'Llamó por dolor.\nSe agenda control.',
  writtenAt: '2026-12-28T15:00:00Z',
  appointmentId: null,
  appointmentStartsAt: null,
};
const ofVisit: ClinicalNote = {
  ...loose,
  id: 'n-1',
  dentistName: 'Carla Mora',
  text: 'Resina en la pieza 16.',
  writtenAt: '2026-12-07T14:40:00Z',
  appointmentId: 'a-1',
  appointmentStartsAt: '2026-12-07T14:00:00Z',
};

const LIST = '/api/patients/p-1/clinical-notes';
const listUrl = (page = 1) => `${LIST}?page=${page}&pageSize=20`;

describe('ClinicalNotesPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;
  let page: ClinicalNotesPage;

  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await harness.fixture.whenStable();
  };
  const open = async (query = '', role: Role = 'Dentist') => {
    sessionStorage.clear();
    storeSession(fakeSession(role));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'pacientes/:id/notas', component: ClinicalNotesPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoMaterialAnimations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    page = await harness.navigateByUrl(`/pacientes/p-1/notas${query}`, ClinicalNotesPage);
  };
  const respondList = async (items: ClinicalNote[], pageNumber = 1, totalCount = items.length) => {
    backend
      .expectOne(listUrl(pageNumber))
      .flush({ items, page: pageNumber, pageSize: 20, totalCount });
    await settle();
  };
  const respond = async (items: ClinicalNote[], pageNumber = 1, totalCount = items.length) => {
    backend.expectOne('/api/patients/p-1').flush(patient);
    await respondList(items, pageNumber, totalCount);
  };
  const failList = async () => {
    backend
      .expectOne(listUrl())
      .flush({ code: 'INTERNAL' }, { status: 500, statusText: 'Server Error' });
    await settle();
  };
  const element = () => harness.fixture.nativeElement as HTMLElement;
  const alert = () => element().querySelector('[role="alert"] p')?.textContent?.trim();
  const texts = () =>
    Array.from(element().querySelectorAll('.notes .text'), (text) => text.textContent);
  const click = async (selector: string) => {
    element().querySelector<HTMLElement>(selector)!.click();
    await settle();
  };
  const type = async (value: string) => {
    const field = element().querySelector('textarea')!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await settle();
  };
  const submit = async () => {
    element().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const expectPost = () => backend.expectOne({ method: 'POST', url: LIST });
  const dialogButton = (label: string) =>
    Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-container button')).find(
      (button) => button.textContent?.trim() === label,
    )!;

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.inject(MatSnackBar).dismiss();
    backend.verify();
  });

  it('shows a loading bar, then the patient and the notes', async () => {
    await open();
    expect(element().querySelector('mat-progress-bar')).not.toBeNull();

    await respond([loose, ofVisit]);

    expect(element().querySelector('mat-progress-bar')).toBeNull();
    expect(element().querySelector('.subtitle')?.textContent).toBe(
      `Ana Lucía Pérez · Cédula 1710034065 · ${ageOn('1990-05-20', clinicToday())} años`,
    );
    expect(texts()).toEqual([loose.text, ofVisit.text]);
    const metas = Array.from(element().querySelectorAll('.meta'), (meta) => meta.textContent);
    expect(metas[0]).toContain('28 de diciembre de 2026, 10:00');
    expect(metas[0]).toContain('Andrés Vega');
    expect(metas[0]).not.toContain('Consulta');
    expect(metas[1]).toContain('Consulta del 7 de diciembre de 2026, 09:00');
    expect(element().querySelector('mat-paginator')).toBeNull();
  });

  it('says when there are no notes', async () => {
    await open();
    await respond([]);

    expect(element().textContent).toContain('Este paciente aún no tiene notas clínicas.');
  });

  it('lets an admin only read', async () => {
    await open('', 'Admin');
    await respond([loose]);

    expect(texts()).toEqual([loose.text]);
    expect(element().querySelector('.new')).toBeNull();
  });

  it('keeps the page in the URL, without asking for the patient again', async () => {
    await open('?page=2');
    await respond([ofVisit], 2, 21);

    await click('button[aria-label="Página anterior"]');
    await respondList([loose], 1, 21);

    expect(texts()).toEqual([loose.text]);
    expect(TestBed.inject(Router).url).toBe('/pacientes/p-1/notas');
  });

  it('goes to the last page when the URL is past the end', async () => {
    await open('?page=9');
    await respond([], 9, 21);

    await respondList([ofVisit], 2, 21);

    expect(texts()).toEqual([ofVisit.text]);
    expect(TestBed.inject(Router).url).toBe('/pacientes/p-1/notas?page=2');
  });

  it('saves a note and shows it first', async () => {
    await open();
    await respond([]);
    await click('.new');
    expect(document.activeElement?.tagName).toBe('TEXTAREA');

    await type('  Llamó por dolor.\nSe agenda control. ');
    await submit();
    const call = expectPost();
    expect(call.request.body).toEqual({ text: loose.text });
    call.flush(loose, { status: 201, statusText: 'Created' });
    await settle();
    await respondList([loose]);

    expect(texts()).toEqual([loose.text]);
    expect(element().querySelector('form')).toBeNull();
    expect(document.activeElement?.classList).toContain('new');
    expect(document.body.textContent).toContain('Nota guardada.');
    expect(page.hasUnsavedChanges()).toBe(false);
  });

  it('goes back to the first page after saving from another one', async () => {
    await open('?page=2');
    await respond([ofVisit], 2, 21);
    await click('.new');
    await type('Control');
    await submit();
    expectPost().flush(loose);
    await settle();

    await respondList([loose], 1, 22);

    expect(TestBed.inject(Router).url).toBe('/pacientes/p-1/notas');
    expect(texts()).toEqual([loose.text]);
  });

  it.each(['', '   \n '])('asks for a text when it is %j', async (value) => {
    await open();
    await respond([]);
    await click('.new');

    await type(value);
    await submit();

    expect(element().querySelector('mat-error')?.textContent?.trim()).toBe('Escribe la nota.');
    backend.expectNone({ method: 'POST', url: LIST });
  });

  it('does not send a text that is too long', async () => {
    await open();
    await respond([]);
    await click('.new');

    await type('a'.repeat(4001));
    await submit();

    expect(element().querySelector('mat-error')?.textContent?.trim()).toBe(
      'Usa como máximo 4000 caracteres.',
    );
    backend.expectNone({ method: 'POST', url: LIST });
  });

  it('keeps the text when saving fails, and sends only once at a time', async () => {
    await open();
    await respond([]);
    await click('.new');
    await type('Control');

    await submit();
    await submit();
    expectPost().flush({ code: 'VALIDATION' }, { status: 400, statusText: 'Bad Request' });
    await settle();

    expect(alert()).toBe('Algunos datos no son válidos. Revisa el formulario.');
    expect(element().querySelector('textarea')?.value).toBe('Control');
    expect(page.hasUnsavedChanges()).toBe(true);
  });

  it('says that the note was saved when the list cannot be updated, and retries', async () => {
    await open();
    await respond([]);
    await click('.new');
    await type('Control');
    await submit();
    expectPost().flush(loose);
    await settle();
    await failList();

    expect(alert()).toBe('La nota se guardó, pero no se pudo actualizar la lista.');
    expect(element().querySelector('form')).toBeNull();

    await click('.retry');
    await respondList([loose]);
    expect(alert()).toBeUndefined();
    expect(texts()).toEqual([loose.text]);
  });

  it('cancels at once when nothing was written', async () => {
    await open();
    await respond([]);
    await click('.new');
    expect(page.hasUnsavedChanges()).toBe(false);

    await click('.cancel');

    expect(document.querySelector('mat-dialog-container')).toBeNull();
    expect(element().querySelector('form')).toBeNull();
  });

  it('asks before discarding a note, and opens an empty form the next time', async () => {
    await open();
    await respond([]);
    await click('.new');
    await type('Control');
    expect(page.hasUnsavedChanges()).toBe(true);

    await click('.cancel');
    dialogButton('Seguir escribiendo').click();
    await settle();
    expect(element().querySelector('textarea')?.value).toBe('Control');

    await click('.cancel');
    dialogButton('Descartar').click();
    await settle();
    expect(page.hasUnsavedChanges()).toBe(false);

    await click('.new');
    expect(element().querySelector('textarea')?.value).toBe('');
  });

  it('explains a loading error and retries', async () => {
    await open();
    const list = backend.expectOne(listUrl());
    backend
      .expectOne('/api/patients/p-1')
      .flush({ code: 'NOT-FOUND' }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(list.cancelled).toBe(true);
    expect(alert()).toBe('El paciente no existe o ya no está disponible.');
    expect(element().querySelector('.new')).toBeNull();

    await click('.retry');
    await respond([loose]);

    expect(alert()).toBeUndefined();
    expect(texts()).toEqual([loose.text]);
  });
});
