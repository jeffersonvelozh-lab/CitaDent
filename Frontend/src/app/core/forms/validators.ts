import { ValidatorFn } from '@angular/forms';

/** Like `Validators.required`, but blank text counts as empty. */
export const requiredText: ValidatorFn = (control) =>
  typeof control.value === 'string' && control.value.trim() === '' ? { required: true } : null;

/** A whole number (empty values are left to `Validators.required`). */
export const integer: ValidatorFn = (control) => {
  const value: unknown = control.value;
  return typeof value === 'number' && !Number.isInteger(value) ? { integer: true } : null;
};

/** At most `digits` decimals, as money is stored (for example, 2 for cents). */
export function maxDecimals(digits: number): ValidatorFn {
  const factor = 10 ** digits;
  return (control) => {
    const value: unknown = control.value;
    if (typeof value !== 'number') {
      return null;
    }
    const scaled = value * factor;
    return Math.abs(scaled - Math.round(scaled)) > 1e-6 ? { maxDecimals: { digits } } : null;
  };
}
