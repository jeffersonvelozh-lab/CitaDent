import { FormArray, FormControl, FormGroup } from '@angular/forms';

import {
  BlockValue,
  blocksByDay,
  endAfterStart,
  noOverlap,
  toScheduleRequest,
  toTimeInput,
} from './working-hours';

const block = ({ start, end }: BlockValue) =>
  new FormGroup({ start: new FormControl(start), end: new FormControl(end) });
const day = (...blocks: BlockValue[]) => new FormArray(blocks.map(block));

describe('working hours', () => {
  it('turns the API times into time input values', () => {
    expect(toTimeInput('08:30:00')).toBe('08:30');
    expect(toTimeInput('14:00')).toBe('14:00');
  });

  it('groups the schedule by day', () => {
    const days = blocksByDay([
      { day: 'Monday', start: '08:00:00', end: '12:00:00' },
      { day: 'Monday', start: '14:00:00', end: '18:00:00' },
      { day: 'Saturday', start: '09:00:00', end: '13:00:00' },
    ]);

    expect(days.Monday).toEqual([
      { start: '08:00', end: '12:00' },
      { start: '14:00', end: '18:00' },
    ]);
    expect(days.Saturday).toEqual([{ start: '09:00', end: '13:00' }]);
    expect(days.Sunday).toEqual([]);
  });

  it('sends the schedule from Monday, ordered by start time', () => {
    const days = blocksByDay([]);
    days.Friday.push({ start: '08:00', end: '12:00' });
    days.Monday.push({ start: '14:00', end: '18:00' }, { start: '08:00', end: '12:00' });

    expect(toScheduleRequest(days)).toEqual([
      { day: 'Monday', start: '08:00', end: '12:00' },
      { day: 'Monday', start: '14:00', end: '18:00' },
      { day: 'Friday', start: '08:00', end: '12:00' },
    ]);
  });

  it.each([
    [{ start: '08:00', end: '12:00' }, null],
    [{ start: '12:00', end: '12:00' }, { endBeforeStart: true }],
    [{ start: '12:00', end: '08:00' }, { endBeforeStart: true }],
    [{ start: '08:00', end: '' }, null],
  ])('endAfterStart on %j gives %j', (value, errors) => {
    expect(endAfterStart(block(value))).toEqual(errors);
  });

  it('rejects blocks that overlap on the same day', () => {
    expect(
      noOverlap(day({ start: '08:00', end: '12:00' }, { start: '11:30', end: '14:00' })),
    ).toEqual({ overlap: true });
    // Order in the editor does not matter.
    expect(
      noOverlap(day({ start: '10:00', end: '11:00' }, { start: '08:00', end: '12:00' })),
    ).toEqual({ overlap: true });
  });

  it('accepts blocks that touch, and ignores incomplete or reversed ones', () => {
    expect(
      noOverlap(day({ start: '08:00', end: '12:00' }, { start: '12:00', end: '14:00' })),
    ).toBeNull();
    expect(
      noOverlap(day({ start: '08:00', end: '12:00' }, { start: '09:00', end: '' })),
    ).toBeNull();
    expect(
      noOverlap(day({ start: '08:00', end: '12:00' }, { start: '11:00', end: '09:00' })),
    ).toBeNull();
    expect(noOverlap(day())).toBeNull();
  });
});
