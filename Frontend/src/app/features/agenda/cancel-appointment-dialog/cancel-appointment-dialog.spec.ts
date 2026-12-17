import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';

import { provideNoMaterialAnimations } from '../../../testing/material.testing';
import { AgendaItem, Appointment } from '../agenda.models';
import { ALREADY_STARTED_MESSAGE, openCancelAppointmentDialog } from './cancel-appointment-dialog';

const appointment: AgendaItem = {
  id: 'a-1',
  startsAt: '2026-12-16T13:00:00Z',
  endsAt: '2026-12-16T13:45:00Z',
  status: 'Scheduled',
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

describe('CancelAppointmentDialog', () => {
  let backend: HttpTestingController;
  let result: Appointment | undefined | 'open';

  const open = async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoMaterialAnimations()],
    });
    backend = TestBed.inject(HttpTestingController);
    result = 'open';
    openCancelAppointmentDialog(TestBed.inject(MatDialog), appointment).subscribe(
      (value) => (result = value),
    );
    await settle();
  };
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    TestBed.tick();
  };
  const container = () => document.querySelector('mat-dialog-container')!;
  const reasonField = () =>
    container().querySelector<HTMLTextAreaElement>('[formcontrolname="reason"]')!;
  const typeReason = async (value: string) => {
    reasonField().value = value;
    reasonField().dispatchEvent(new Event('input'));
    reasonField().dispatchEvent(new Event('blur'));
    await settle();
  };
  const submit = async () => {
    container().querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const cancelCall = () => backend.expectOne('/api/appointments/a-1/cancel');
  const alert = () => container().querySelector('[role="alert"]')?.textContent?.trim();

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    backend.verify();
  });

  it('shows which appointment is cancelled', async () => {
    await open();

    const details = container().querySelector('.details')?.textContent?.replace(/\s+/g, ' ');
    expect(details).toContain('Ana Pérez');
    expect(details).toContain('miércoles, 16 de diciembre de 2026, 08:00–08:45');
    expect(details).toContain('Limpieza');
  });

  it.each([[''], ['   ']])('asks for a reason when it is %j (RN-08)', async (value) => {
    await open();

    await typeReason(value);
    await submit();

    expect(container().querySelector('mat-error')?.textContent?.trim()).toBe(
      'Indica el motivo de la cancelación.',
    );
    backend.expectNone('/api/appointments/a-1/cancel');
    expect(result).toBe('open');
  });

  it('cancels with the trimmed reason and closes with the appointment', async () => {
    await open();

    await typeReason('  Viaje del paciente  ');
    await submit();
    const call = cancelCall();
    expect(call.request.body).toEqual({ reason: 'Viaje del paciente' });
    const cancelled = { id: 'a-1', status: 'Cancelled' } as Appointment;
    call.flush(cancelled);
    await settle();

    expect(result).toEqual(cancelled);
  });

  it.each([
    ['RN-07', 409, 'Solo se puede cambiar el estado de una cita agendada.'],
    ['RN-08', 422, 'Indica el motivo de la cancelación.'],
    ['VALIDATION', 400, ALREADY_STARTED_MESSAGE],
  ])('explains %s and stays open', async (code, status, message) => {
    await open();

    await typeReason('Viaje');
    await submit();
    cancelCall().flush({ code }, { status, statusText: 'Error' });
    await settle();

    expect(alert()).toBe(message);
    expect(result).toBe('open');
  });

  it('closes with nothing when dismissed', async () => {
    await open();

    Array.from(container().querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Volver')!
      .click();
    await settle();

    expect(result).toBeUndefined();
  });
});
