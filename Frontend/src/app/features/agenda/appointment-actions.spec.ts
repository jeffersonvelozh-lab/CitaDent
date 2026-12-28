import { availableActions } from './appointment-actions';

describe('availableActions', () => {
  const startsAt = '2026-12-16T13:00:00Z';
  const before = new Date('2026-12-16T12:59:00Z');
  const atStart = new Date(startsAt);
  const after = new Date('2026-12-16T15:00:00Z');
  const item = (status: 'Scheduled' | 'Completed' | 'Cancelled' | 'NoShow' = 'Scheduled') => ({
    status,
    startsAt,
    dentistId: 'd-1',
  });
  const reception = { role: 'Reception' as const, dentistId: null };
  const admin = { role: 'Admin' as const, dentistId: null };
  const ownDentist = { role: 'Dentist' as const, dentistId: 'd-1' };
  const otherDentist = { role: 'Dentist' as const, dentistId: 'd-2' };

  it('lets Admin and Reception only cancel before the start', () => {
    expect(availableActions(item(), reception, before)).toEqual(['cancel']);
    expect(availableActions(item(), admin, before)).toEqual(['cancel']);
    expect(availableActions(item(), ownDentist, before)).toEqual([]);
  });

  it.each([atStart, after])('from the start (%s) no longer offers cancelling', (now) => {
    expect(availableActions(item(), reception, now)).toEqual(['noShow']);
    expect(availableActions(item(), admin, now)).toEqual(['complete', 'noShow']);
  });

  it('lets only the assigned dentist complete, from the start (RN-09)', () => {
    expect(availableActions(item(), ownDentist, after)).toEqual(['complete']);
    expect(availableActions(item(), otherDentist, after)).toEqual([]);
    expect(availableActions(item(), { role: 'Dentist', dentistId: null }, after)).toEqual([]);
  });

  it.each(['Completed', 'Cancelled', 'NoShow'] as const)(
    'offers Admin and Reception nothing for an appointment that is %s (RN-07)',
    (status) => {
      expect(availableActions(item(status), admin, before)).toEqual([]);
      expect(availableActions(item(status), admin, after)).toEqual([]);
      expect(availableActions(item(status), reception, after)).toEqual([]);
    },
  );

  it('lets only the assigned dentist write the note of a completed appointment', () => {
    expect(availableActions(item('Completed'), ownDentist, after)).toEqual(['writeNote']);
    expect(availableActions(item('Completed'), otherDentist, after)).toEqual([]);
    expect(
      availableActions(item('Completed'), { role: 'Dentist', dentistId: null }, after),
    ).toEqual([]);
    expect(availableActions(item('Cancelled'), ownDentist, after)).toEqual([]);
    expect(availableActions(item('NoShow'), ownDentist, after)).toEqual([]);
  });
});
