import {
  formatDateTime,
  addDays,
  ageOn,
  clinicDayOf,
  clinicTime,
  clinicToday,
  formatDayLong,
  formatDayShort,
  formatWeekRange,
  isClinicDay,
  startOfWeek,
} from './clinic-date';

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

describe('clinicTime', () => {
  it('shows an instant in the clinic time zone', () => {
    expect(clinicTime('2026-12-16T13:30:00Z')).toBe('08:30');
    expect(clinicTime('2026-12-16T08:30:00-05:00')).toBe('08:30');
    // 04:15 UTC is 23:15 of the day before at the clinic, on a 24-hour clock.
    expect(clinicTime('2026-12-17T04:15:00Z')).toBe('23:15');
  });
});

describe('isClinicDay', () => {
  it.each(['2026-12-16', '2028-02-29'])('accepts %s', (value) => {
    expect(isClinicDay(value)).toBe(true);
  });

  it.each(['', null, '2026-02-29', '2026-13-01', '2026-12-00', '16/12/2026', '2026-12-16T00:00'])(
    'rejects %j',
    (value) => {
      expect(isClinicDay(value)).toBe(false);
    },
  );
});

describe('addDays', () => {
  it.each([
    ['2026-12-16', 1, '2026-12-17'],
    ['2026-12-16', -1, '2026-12-15'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2027-01-01', -1, '2026-12-31'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2026-12-16', 7, '2026-12-23'],
  ])('%s plus %i days is %s', (day, days, expected) => {
    expect(addDays(day, days)).toBe(expected);
  });
});

describe('formatDayLong', () => {
  it('writes the day in Spanish', () => {
    expect(formatDayLong('2026-12-16')).toBe('miércoles, 16 de diciembre de 2026');
    expect(formatDayLong('2027-01-04')).toBe('lunes, 4 de enero de 2027');
  });
});

describe('clinicDayOf', () => {
  it('gives the clinic day of an instant, not the UTC day', () => {
    expect(clinicDayOf('2026-12-16T13:00:00Z')).toBe('2026-12-16');
    // 03:00 UTC on 17 December is 22:00 on 16 December in Guayaquil.
    expect(clinicDayOf('2026-12-17T03:00:00Z')).toBe('2026-12-16');
    expect(clinicDayOf('2026-12-17T05:00:00Z')).toBe('2026-12-17');
    expect(clinicDayOf('2026-12-16T23:59:00-05:00')).toBe('2026-12-16');
  });
});

describe('startOfWeek', () => {
  it.each([
    ['2026-12-14', '2026-12-14'],
    ['2026-12-16', '2026-12-14'],
    ['2026-12-20', '2026-12-14'],
    ['2026-12-21', '2026-12-21'],
    ['2027-01-01', '2026-12-28'],
    ['2026-03-01', '2026-02-23'],
  ])('the Monday of the week of %s is %s', (day, monday) => {
    expect(startOfWeek(day)).toBe(monday);
  });
});

describe('formatDayShort', () => {
  it('writes the day in Spanish without the year', () => {
    expect(formatDayShort('2026-12-14')).toBe('lunes, 14 de diciembre');
    expect(formatDayShort('2026-12-20')).toBe('domingo, 20 de diciembre');
  });
});

describe('formatWeekRange', () => {
  it('writes the week from Monday to Sunday', () => {
    expect(formatWeekRange('2026-12-14')).toBe('14 al 20 de diciembre de 2026');
  });

  it('names both months when the week crosses months', () => {
    expect(formatWeekRange('2026-11-30')).toBe('30 de noviembre al 6 de diciembre de 2026');
  });

  it('names both years when the week crosses years', () => {
    expect(formatWeekRange('2026-12-28')).toBe('28 de diciembre de 2026 al 3 de enero de 2027');
  });
});

describe('formatDateTime', () => {
  it('writes the day and the hour of the clinic, not the ones in UTC', () => {
    expect(formatDateTime('2026-12-09T02:15:00Z', 'America/Guayaquil')).toBe(
      '8 de diciembre de 2026, 21:15',
    );
  });
});
