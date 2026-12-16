/** A procedure as the API returns it. */
export interface Procedure {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly durationMinutes: number;
  readonly basePrice: number;
  readonly isActive: boolean;
}

/** Body of `POST /api/procedures` and `PUT /api/procedures/{id}`. */
export interface ProcedureRequest {
  readonly name: string;
  readonly description: string | null;
  readonly durationMinutes: number;
  readonly basePrice: number;
}

export const PROCEDURE_NAME_MAX_LENGTH = 100;
export const PROCEDURE_DESCRIPTION_MAX_LENGTH = 300;
/** The backend only asks for more than zero (RN-16); a day is a sensible upper limit. */
export const PROCEDURE_MAX_DURATION_MINUTES = 1440;
/** `numeric(10, 2)` in the database. */
export const PROCEDURE_MAX_PRICE = 99_999_999.99;
