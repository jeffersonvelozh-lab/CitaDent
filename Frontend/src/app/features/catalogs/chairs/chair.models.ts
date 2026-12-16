/** A dental chair as the API returns it. */
export interface Chair {
  readonly id: string;
  readonly name: string;
  readonly isActive: boolean;
}

/** Body of `POST /api/chairs` and `PUT /api/chairs/{id}`. */
export interface ChairRequest {
  readonly name: string;
}

/** `Chair.NameMaxLength` in the domain. */
export const CHAIR_NAME_MAX_LENGTH = 50;
