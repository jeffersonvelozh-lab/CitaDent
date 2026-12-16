import {
  DentistFormValue,
  scheduleSummary,
  toRegisterDentistRequest,
  toUpdateDentistRequest,
} from './dentist.models';

const value: DentistFormValue = {
  email: ' Valeria.Ruiz@Clinica.EC ',
  password: ' una clave larga ',
  firstName: ' Valeria ',
  lastName: 'Ruiz ',
  licenseNumber: ' MSP-123 ',
  specialty: '   ',
};

describe('dentist models', () => {
  it('trims the professional data and sends an empty specialty as null', () => {
    expect(toUpdateDentistRequest(value)).toEqual({
      firstName: 'Valeria',
      lastName: 'Ruiz',
      licenseNumber: 'MSP-123',
      specialty: null,
    });
  });

  it('normalizes the email like the backend and keeps the password as typed', () => {
    expect(toRegisterDentistRequest({ ...value, specialty: ' Endodoncia ' })).toEqual({
      firstName: 'Valeria',
      lastName: 'Ruiz',
      licenseNumber: 'MSP-123',
      specialty: 'Endodoncia',
      email: 'valeria.ruiz@clinica.ec',
      password: ' una clave larga ',
    });
  });

  it('counts the days of the week with working hours', () => {
    expect(scheduleSummary([])).toBe('Sin horario');
    expect(scheduleSummary([{ day: 'Monday', start: '08:00:00', end: '12:00:00' }])).toBe('1 día');
    expect(
      scheduleSummary([
        { day: 'Monday', start: '08:00:00', end: '12:00:00' },
        { day: 'Monday', start: '14:00:00', end: '18:00:00' },
        { day: 'Wednesday', start: '09:00:00', end: '12:00:00' },
      ]),
    ).toBe('2 días');
  });
});
