import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';

import { provideNoMaterialAnimations } from '../../../../testing/material.testing';
import { OdontogramEntry } from '../odontogram.models';
import { openRecordConditionDialog, RecordConditionDialogData } from './record-condition-dialog';

const URL = '/api/patients/p-1/odontogram/entries';

const saved: OdontogramEntry = {
  id: 'e-1',
  tooth: 16,
  surface: 'Lingual',
  condition: 'Caries',
  dentistId: 'd-1',
  dentistName: 'Carla Mora',
  recordedAt: '2026-12-28T15:00:00Z',
};

describe('RecordConditionDialog', () => {
  let backend: HttpTestingController;
  let result: OdontogramEntry | undefined | 'open';

  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();
  };
  const open = async (data: Partial<RecordConditionDialogData> = {}) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoMaterialAnimations()],
    });
    backend = TestBed.inject(HttpTestingController);
    result = 'open';
    openRecordConditionDialog(TestBed.inject(MatDialog), {
      patientId: 'p-1',
      tooth: 16,
      surface: 'Lingual',
      current: null,
      ...data,
    }).subscribe((value) => (result = value));
    await settle();
  };
  const container = () => document.querySelector('mat-dialog-container')!;
  const radios = () => Array.from(container().querySelectorAll('mat-radio-button'));
  const labels = () => radios().map((radio) => radio.textContent?.trim());
  const choose = async (label: string) => {
    radios()
      .find((radio) => radio.textContent?.trim() === label)!
      .querySelector('input')!
      .click();
    await settle();
  };
  const submit = async () => {
    container().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const alert = () => container().querySelector('[role="alert"]')?.textContent?.trim();

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    backend.verify();
  });

  it('offers the conditions of a surface, naming it as dentists do', async () => {
    await open();

    expect(container().querySelector('h2')?.textContent).toContain('Pieza 16 · Palatina');
    expect(container().textContent).toContain('Estado actual: Sin registro');
    expect(labels()).toEqual(['Sana', 'Caries', 'Fractura', 'Restauración', 'Sellante']);
  });

  it('offers the conditions of the whole tooth', async () => {
    await open({ surface: null });

    expect(container().querySelector('h2')?.textContent).toContain('Pieza 16 · Pieza completa');
    expect(labels()).toEqual(['Presente', 'Ausente', 'Corona', 'Extracción indicada']);
  });

  it('does not let the current condition be recorded again', async () => {
    await open({ current: 'Caries' });

    expect(labels()).toContain('Caries (actual)');
    const disabled = radios().filter((radio) => radio.querySelector('input')!.disabled);
    expect(disabled.map((radio) => radio.textContent?.trim())).toEqual(['Caries (actual)']);
  });

  it('asks for a condition before sending', async () => {
    await open();

    await submit();

    expect(alert()).toBe('Elige el nuevo estado.');
    backend.expectNone(URL);
  });

  it.each([
    ['Lingual', 'Caries', 'Caries'],
    [null, 'Extracción indicada', 'ExtractionIndicated'],
  ] as const)('records %s as %s and closes with the entry', async (surface, label, condition) => {
    await open({ surface });

    await choose(label);
    await submit();

    const call = backend.expectOne(URL);
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual({ tooth: 16, surface, condition });
    call.flush(saved, { status: 201, statusText: 'Created' });
    await settle();
    expect(result).toEqual(saved);
  });

  it('sends only once and cannot be closed while saving', async () => {
    await open();
    await choose('Caries');

    await submit();
    await submit();

    const buttons = Array.from(container().querySelectorAll<HTMLButtonElement>('button'));
    expect(buttons.map((button) => button.disabled)).toEqual([true, true]);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27 }));
    await settle();
    expect(result).toBe('open');
    backend.expectOne(URL).flush(saved);
    await settle();
  });

  it('shows an API error in Spanish and keeps the choice to retry', async () => {
    await open();
    await choose('Caries');
    await submit();
    backend.expectOne(URL).flush({ code: 'RN-13' }, { status: 422, statusText: 'Unprocessable' });
    await settle();

    expect(alert()).toContain('no son válidos en la numeración FDI');
    expect(result).toBe('open');

    await submit();
    const retry = backend.expectOne(URL);
    expect(retry.request.body.condition).toBe('Caries');
    retry.flush(saved);
    await settle();
    expect(result).toEqual(saved);
  });

  it('closes with nothing when dismissed', async () => {
    await open();

    container().querySelector<HTMLButtonElement>('button[type="button"]')!.click();
    await settle();

    expect(result).toBeUndefined();
  });
});
