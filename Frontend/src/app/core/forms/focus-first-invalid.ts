import { afterNextRender, Injector } from '@angular/core';

/**
 * A field that shows an error. Material marks its form field with `mat-form-field-invalid` (also
 * when an `ErrorStateMatcher` decides it), but leaves `aria-invalid` out on an empty required
 * field, so both are looked for.
 */
const INVALID_FIELD = [
  '.mat-form-field-invalid input',
  '.mat-form-field-invalid textarea',
  '.mat-form-field-invalid mat-select',
  '[aria-invalid="true"]',
].join(', ');

/**
 * After the next render, moves the focus to the first field of `host` that shows an error, so a
 * keyboard or screen reader user lands on what to fix after a rejected submit. Call it after
 * `markAllAsTouched()`. Does nothing when no field shows an error.
 */
export function focusFirstInvalid(host: HTMLElement, injector: Injector): void {
  afterNextRender(
    { write: () => host.querySelector<HTMLElement>(INVALID_FIELD)?.focus() },
    { injector },
  );
}
