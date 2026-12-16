import { FormControl, FormGroup } from '@angular/forms';

import {
  documentNumberValidator,
  guardianRequiredForMinor,
  isMinor,
  isValidCedula,
  isValidPassport,
  notInFuture,
  requiredText,
} from './patient-validators';

describe('patient validators', () => {
  describe('isValidCedula', () => {
    it.each(['1710034065', '0926687856', '3050000003'])('accepts %s', (value) => {
      expect(isValidCedula(value)).toBe(true);
    });

    it.each([
      ['too short', '171003406'],
      ['too long', '17100340651'],
      ['letters', '171003406A'],
      ['province 00', '0010034065'],
      ['province 25', '2510034065'],
      ['third digit 6', '1760034065'],
      ['wrong check digit', '1710034066'],
      ['blank', ''],
    ])('rejects %s', (_case, value) => {
      expect(isValidCedula(value)).toBe(false);
    });
  });

  describe('isValidPassport', () => {
    it.each(['AB123', 'ab12345', '123456789'])('accepts %s', (value) => {
      expect(isValidPassport(value)).toBe(true);
    });

    it.each(['AB12', 'AB-12345', 'AB 12345', ''])('rejects "%s"', (value) => {
      expect(isValidPassport(value)).toBe(false);
    });
  });

  it('treats blank text as missing', () => {
    expect(requiredText(new FormControl('   '))).toEqual({ required: true });
    expect(requiredText(new FormControl(' Ana '))).toBeNull();
  });

  describe('documentNumberValidator', () => {
    const groupWith = (documentType: string, documentNumber: string) => {
      const control = new FormGroup({
        documentType: new FormControl(documentType),
        documentNumber: new FormControl(documentNumber, documentNumberValidator),
      }).controls.documentNumber;
      // A control is first validated before it has a parent: validate again, as the form does.
      control.updateValueAndValidity();
      return control;
    };

    it('checks a cédula', () => {
      expect(groupWith('Cedula', '1710034065').errors).toBeNull();
      expect(groupWith('Cedula', '1710034066').errors).toEqual({ cedula: true });
    });

    it('checks a passport', () => {
      expect(groupWith('Passport', 'ab12345').errors).toBeNull();
      expect(groupWith('Passport', '1234').errors).toEqual({ passport: true });
    });

    it('leaves an empty number to the required validator', () => {
      expect(groupWith('Cedula', '').errors).toBeNull();
    });
  });

  describe('notInFuture', () => {
    const validator = notInFuture(() => '2026-12-16');

    it.each([
      ['2026-12-16', null],
      ['1990-05-20', null],
      ['', null],
      ['2026-12-17', { future: true }],
      ['16/12/2026', { date: true }],
    ])('%s gives %j', (value, errors) => {
      expect(validator(new FormControl(value))).toEqual(errors);
    });
  });

  describe('guardianRequiredForMinor (RN-12)', () => {
    const today = '2026-12-16';
    const form = (birthDate: string, guardianName = '', guardianPhone = '') =>
      new FormGroup(
        {
          birthDate: new FormControl(birthDate),
          guardianName: new FormControl(guardianName),
          guardianPhone: new FormControl(guardianPhone),
        },
        { validators: guardianRequiredForMinor(() => today) },
      );

    it('asks a minor for the guardian name and phone', () => {
      expect(form('2010-03-01').errors).toEqual({ guardianRequired: { name: true, phone: true } });
      expect(form('2010-03-01', 'Rosa Mora').errors).toEqual({
        guardianRequired: { name: false, phone: true },
      });
      expect(form('2010-03-01', '  ', '0991234567').errors).toEqual({
        guardianRequired: { name: true, phone: false },
      });
      expect(form('2010-03-01', 'Rosa Mora', '0991234567').errors).toBeNull();
    });

    it('stops asking on the 18th birthday', () => {
      expect(form('2008-12-17').errors).not.toBeNull();
      expect(form('2008-12-16').errors).toBeNull();
    });

    it('does not ask without a valid birth date', () => {
      expect(form('').errors).toBeNull();
      expect(form('2030-01-01').errors).toBeNull();
    });

    it('works out whether someone is a minor', () => {
      expect(isMinor('2008-12-17', today)).toBe(true);
      expect(isMinor('2008-12-16', today)).toBe(false);
      expect(isMinor(null, today)).toBe(false);
    });
  });
});
