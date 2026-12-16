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

export interface PatientSearch {
  readonly term: string;
  readonly includeInactive: boolean;
  /** From 1. */
  readonly page: number;
}

export const PATIENTS_PAGE_SIZE = 20;
