export type BloodType =
  | 'APositive'
  | 'ANegative'
  | 'BPositive'
  | 'BNegative'
  | 'AbPositive'
  | 'AbNegative'
  | 'OPositive'
  | 'ONegative';

export const BLOOD_TYPE_LABELS: Readonly<Record<BloodType, string>> = {
  APositive: 'A+',
  ANegative: 'A−',
  BPositive: 'B+',
  BNegative: 'B−',
  AbPositive: 'AB+',
  AbNegative: 'AB−',
  OPositive: 'O+',
  ONegative: 'O−',
};

/** Same limit as `MedicalHistory.TextMaxLength` in the backend. */
export const HISTORY_TEXT_MAX_LENGTH = 1000;

/** What to write when the patient was asked and has none: an empty field means "not known". */
export const NO_KNOWN_ALLERGIES = 'Ninguna conocida';

/** Body of `PUT /api/patients/{id}/medical-history`, which replaces the whole history. */
export interface MedicalHistoryRequest {
  readonly bloodType: BloodType | null;
  readonly allergies: string | null;
  readonly medicalConditions: string | null;
  readonly currentMedications: string | null;
  readonly observations: string | null;
}

/** As the API returns it: every field is null when nothing was recorded. */
export interface MedicalHistory extends MedicalHistoryRequest {
  readonly patientId: string;
}

/** What the form holds: an empty text for what is not recorded. */
export interface MedicalHistoryFormValue {
  readonly bloodType: BloodType | '';
  readonly allergies: string;
  readonly medicalConditions: string;
  readonly currentMedications: string;
  readonly observations: string;
}

export function toHistoryFormValue(history: MedicalHistory): MedicalHistoryFormValue {
  return {
    bloodType: history.bloodType ?? '',
    allergies: history.allergies ?? '',
    medicalConditions: history.medicalConditions ?? '',
    currentMedications: history.currentMedications ?? '',
    observations: history.observations ?? '',
  };
}

export function toHistoryRequest(value: MedicalHistoryFormValue): MedicalHistoryRequest {
  return {
    bloodType: value.bloodType === '' ? null : value.bloodType,
    allergies: optional(value.allergies),
    medicalConditions: optional(value.medicalConditions),
    currentMedications: optional(value.currentMedications),
    observations: optional(value.observations),
  };
}

export function isEmptyHistory(history: MedicalHistory): boolean {
  return Object.values(toHistoryRequest(toHistoryFormValue(history))).every(
    (value) => value === null,
  );
}

/** True when there is an allergy to watch for, and not a note that there is none. */
export function hasAllergyAlert(allergies: string | null): boolean {
  const text = allergies?.trim().replace(/\.$/, '').toLowerCase() ?? '';
  return text !== '' && text !== NO_KNOWN_ALLERGIES.toLowerCase();
}

function optional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}
