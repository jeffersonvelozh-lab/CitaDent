/** A page of a list, as the API answers it (`PagedResult<T>`). Pages start at 1. */
export interface PagedResult<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalCount: number;
}
