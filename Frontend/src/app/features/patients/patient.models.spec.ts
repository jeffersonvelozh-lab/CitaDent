import {
  Patient,
  PatientFormValue,
  patientSummary,
  toPatientFormValue,
  toPatientRequest,
} from './patient.models';

describe('patient form mapping', () => {
  const formValue: PatientFormValue = {
    documentType: 'Passport',
    documentNumber: ' ab12345 ',
    firstName: '  Ana ',
    lastName: ' Pérez ',
    birthDate: '2012-04-03',
    phone: '   ',
    email: '',
    address: ' Av. Amazonas N34 ',
    guardianName: ' Rosa Mora ',
    guardianPhone: '0991234567',
  };

  it('trims, upper-cases passports and sends empty optional fields as null', () => {
    expect(toPatientRequest(formValue)).toEqual({
      documentType: 'Passport',
      documentNumber: 'AB12345',
      firstName: 'Ana',
      lastName: 'Pérez',
      birthDate: '2012-04-03',
      phone: null,
      email: null,
      address: 'Av. Amazonas N34',
      guardianName: 'Rosa Mora',
      guardianPhone: '0991234567',
    });
  });

  it('keeps a cédula as typed, without spaces', () => {
    expect(
      toPatientRequest({ ...formValue, documentType: 'Cedula', documentNumber: ' 1710034065 ' })
        .documentNumber,
    ).toBe('1710034065');
  });

  it('fills the form with an existing patient', () => {
    const patient: Patient = {
      id: '1',
      documentType: 'Cedula',
      documentNumber: '1710034065',
      firstName: 'Ana',
      lastName: 'Pérez',
      birthDate: '1990-05-20',
      phone: null,
      email: 'ana@correo.test',
      address: null,
      guardianName: null,
      guardianPhone: null,
      isActive: true,
    };

    expect(toPatientFormValue(patient)).toEqual({
      documentType: 'Cedula',
      documentNumber: '1710034065',
      firstName: 'Ana',
      lastName: 'Pérez',
      birthDate: '1990-05-20',
      phone: '',
      email: 'ana@correo.test',
      address: '',
      guardianName: '',
      guardianPhone: '',
    });
  });
});

describe('patientSummary', () => {
  const patient: Patient = {
    id: 'p-1',
    documentType: 'Passport',
    documentNumber: 'AB12345',
    firstName: 'Ana',
    lastName: 'Pérez',
    birthDate: '2024-05-20',
    phone: null,
    email: null,
    address: null,
    guardianName: 'Rosa Mora',
    guardianPhone: '0991234567',
    isActive: true,
  };

  it('says who the patient is in one line', () => {
    expect(patientSummary(patient, '2025-12-28')).toBe('Ana Pérez · Pasaporte AB12345 · 1 año');
    expect(patientSummary({ ...patient, isActive: false }, '2026-12-28')).toBe(
      'Ana Pérez · Pasaporte AB12345 · 2 años · inactivo',
    );
  });
});
