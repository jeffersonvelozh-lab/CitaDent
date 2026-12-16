import { ageOn, clinicToday } from './clinic-date';

describe('clinicToday', () => {
  it('uses the clinic day, not the UTC day', () => {
    // 23:30 UTC on 15 December is 18:30 on 15 December in Guayaquil (UTC-5).
    expect(clinicToday(new Date('2026-12-15T23:30:00Z'))).toBe('2026-12-15');
    // 03:00 UTC on 16 December is still 15 December in Guayaquil.
    expect(clinicToday(new Date('2026-12-16T03:00:00Z'))).toBe('2026-12-15');
    expect(clinicToday(new Date('2026-12-16T05:00:00Z'))).toBe('2026-12-16');
  });

  it('accepts another time zone', () => {
    expect(clinicToday(new Date('2026-12-16T03:00:00Z'), 'UTC')).toBe('2026-12-16');
  });
});

describe('ageOn', () => {
  it.each([
    ['2008-12-16', '2026-12-15', 17],
    ['2008-12-16', '2026-12-16', 18],
    ['2008-12-16', '2026-12-17', 18],
    ['2008-01-31', '2026-02-01', 18],
    ['2026-12-16', '2026-12-16', 0],
    ['1950-06-01', '2026-12-16', 76],
  ])('born %s is %s years old on %s', (birthDate, today, age) => {
    expect(ageOn(birthDate, today)).toBe(age);
  });

  it('treats 28 February as the birthday of someone born on 29 February in non-leap years', () => {
    expect(ageOn('2008-02-29', '2026-02-27')).toBe(17);
    expect(ageOn('2008-02-29', '2026-02-28')).toBe(18);
    expect(ageOn('2008-02-29', '2028-02-28')).toBe(19);
    expect(ageOn('2008-02-29', '2028-02-29')).toBe(20);
  });
});
