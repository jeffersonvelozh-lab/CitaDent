import {
  hasAllergyAlert,
  isEmptyHistory,
  MedicalHistory,
  toHistoryFormValue,
  toHistoryRequest,
} from './medical-history.models';

const empty: MedicalHistory = {
  patientId: 'p-1',
  bloodType: null,
  allergies: null,
  medicalConditions: null,
  currentMedications: null,
  observations: null,
};

describe('medical history models', () => {
  it('sends trimmed texts, and null for what was left blank', () => {
    expect(
      toHistoryRequest({
        bloodType: '',
        allergies: '  Penicilina ',
        medicalConditions: '   ',
        currentMedications: '',
        observations: 'Línea 1\nLínea 2',
      }),
    ).toEqual({
      bloodType: null,
      allergies: 'Penicilina',
      medicalConditions: null,
      currentMedications: null,
      observations: 'Línea 1\nLínea 2',
    });
  });

  it('fills the form and sends back the same history', () => {
    const history: MedicalHistory = { ...empty, bloodType: 'AbNegative', allergies: 'Látex' };
    const { patientId: _, ...request } = history;

    expect(toHistoryRequest(toHistoryFormValue(history))).toEqual(request);
  });

  it('tells an empty history from one with any field', () => {
    expect(isEmptyHistory(empty)).toBe(true);
    expect(isEmptyHistory({ ...empty, bloodType: 'OPositive' })).toBe(false);
    expect(isEmptyHistory({ ...empty, observations: 'Nota' })).toBe(false);
  });

  it.each([
    ['Penicilina', true],
    ['Ninguna conocida', false],
    [' ninguna conocida. ', false],
    ['', false],
    [null, false],
  ])('decides whether %j is an allergy to watch for', (allergies, expected) => {
    expect(hasAllergyAlert(allergies)).toBe(expected);
  });
});
