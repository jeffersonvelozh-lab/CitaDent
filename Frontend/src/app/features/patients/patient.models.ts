import { ageOn } from '../../core/time/clinic-date';

export type DocumentType = 'Cedula' | 'Passport';

export const DOCUMENT_TYPE_LABELS: Readonly<Record<DocumentType, string>> = {
  Cedula: 'Cédula',
  Passport: 'Pasaporte',
};

/** A patient as the API returns it. Age is not included: it depends on the day. */
export interface Patient {
  readonly id: string;
  readonly documentType: DocumentType;
  readonly documentNumber: string;
  readonly firstName: string;
  readonly lastName: string;
  /** `yyyy-MM-dd`. */
  readonly birthDate: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly address: string | null;
  readonly guardianName: string | null;
  readonly guardianPhone: string | null;
  readonly isActive: boolean;
}

/** Who the patient is, in one line: "Ana Pérez · Cédula 1710034065 · 36 años". */
export function patientSummary(patient: Patient, today: string): string {
  const age = ageOn(patient.birthDate, today);
  return [
    `${patient.firstName} ${patient.lastName}`,
    `${DOCUMENT_TYPE_LABELS[patient.documentType]} ${patient.documentNumber}`,
    age === 1 ? '1 año' : `${age} años`,
    ...(patient.isActive ? [] : ['inactivo']),
  ].join(' · ');
}

export interface PatientSearch {
  readonly term: string;
  readonly includeInactive: boolean;
  /** From 1. */
  readonly page: number;
}

export const PATIENTS_PAGE_SIZE = 20;

/** Body of `POST /api/patients` and `PUT /api/patients/{id}` (PUT replaces every field). */
export interface PatientRequest {
  readonly documentType: DocumentType;
  readonly documentNumber: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly birthDate: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly address: string | null;
  readonly guardianName: string | null;
  readonly guardianPhone: string | null;
}

/** What the patient form holds: every field as text. */
export interface PatientFormValue {
  readonly documentType: DocumentType;
  readonly documentNumber: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly birthDate: string;
  readonly phone: string;
  readonly email: string;
  readonly address: string;
  readonly guardianName: string;
  readonly guardianPhone: string;
}

/** Trims the text, sends empty optional fields as null and passports in upper case. */
export function toPatientRequest(value: PatientFormValue): PatientRequest {
  const documentNumber = value.documentNumber.trim();
  return {
    documentType: value.documentType,
    documentNumber:
      value.documentType === 'Passport' ? documentNumber.toUpperCase() : documentNumber,
    firstName: value.firstName.trim(),
    lastName: value.lastName.trim(),
    birthDate: value.birthDate,
    phone: optional(value.phone),
    email: optional(value.email),
    address: optional(value.address),
    guardianName: optional(value.guardianName),
    guardianPhone: optional(value.guardianPhone),
  };
}

/** The form value for an existing patient. */
export function toPatientFormValue(patient: Patient): PatientFormValue {
  return {
    documentType: patient.documentType,
    documentNumber: patient.documentNumber,
    firstName: patient.firstName,
    lastName: patient.lastName,
    birthDate: patient.birthDate,
    phone: patient.phone ?? '',
    email: patient.email ?? '',
    address: patient.address ?? '',
    guardianName: patient.guardianName ?? '',
    guardianPhone: patient.guardianPhone ?? '',
  };
}

function optional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}
