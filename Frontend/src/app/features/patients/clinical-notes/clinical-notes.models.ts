/** Same limit as `ClinicalNote.TextMaxLength` in the backend. */
export const NOTE_TEXT_MAX_LENGTH = 4000;

export const NOTES_PAGE_SIZE = 20;

/** A clinical note as the API returns it. Notes are never edited: a correction is a new note. */
export interface ClinicalNote {
  readonly id: string;
  readonly patientId: string;
  readonly dentistId: string;
  readonly dentistName: string;
  readonly text: string;
  readonly writtenAt: string;
  /** The completed appointment the note is about; null when it is about no visit. */
  readonly appointmentId: string | null;
  readonly appointmentStartsAt: string | null;
}

/** Body of `POST /api/patients/{id}/clinical-notes`: the API adds the dentist and the date. */
export interface ClinicalNoteRequest {
  readonly text: string;
  /** A completed appointment of the patient, assigned to that dentist; left out for no visit. */
  readonly appointmentId?: string;
}
