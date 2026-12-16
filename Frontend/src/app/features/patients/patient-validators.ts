import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

import { ageOn } from '../../core/time/clinic-date';
import { DocumentType } from './patient.models';

export const ADULT_AGE = 18;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CEDULA_COEFFICIENTS = [2, 1, 2, 1, 2, 1, 2, 1, 2];

/**
 * Same check as the backend's `EcuadorianId` (RN-10): 10 digits, a province code from 01 to 24
 * or 30, a third digit below 6 and the modulo 10 check digit.
 */
export function isValidCedula(value: string): boolean {
  if (!/^\d{10}$/.test(value)) {
    return false;
  }
  const province = Number(value.slice(0, 2));
  if ((province < 1 || province > 24) && province !== 30) {
    return false;
  }
  if (Number(value[2]) >= 6) {
    return false;
  }
  const sum = CEDULA_COEFFICIENTS.reduce((total, coefficient, i) => {
    const product = Number(value[i]) * coefficient;
    return total + (product >= 10 ? product - 9 : product);
  }, 0);
  return (10 - (sum % 10)) % 10 === Number(value[9]);
}

/** Passports: at least 5 letters or digits (the backend stores them in upper case). */
export function isValidPassport(value: string): boolean {
  return /^[A-Za-z0-9]{5,}$/.test(value);
}

/** Like `Validators.required`, but blank text counts as empty. */
export const requiredText: ValidatorFn = (control) =>
  typeof control.value === 'string' && control.value.trim() === '' ? { required: true } : null;

/**
 * Checks the document number against the type chosen in the sibling `documentType` control.
 * Re-run it (`updateValueAndValidity`) when the type changes.
 */
export const documentNumberValidator: ValidatorFn = (control) => {
  const value = typeof control.value === 'string' ? control.value.trim() : '';
  if (value === '') {
    return null;
  }
  const type = control.parent?.get('documentType')?.value as DocumentType | undefined;
  if (type === 'Passport') {
    return isValidPassport(value) ? null : { passport: true };
  }
  return isValidCedula(value) ? null : { cedula: true };
};

/** A `yyyy-MM-dd` date that is not after `today()`. */
export function notInFuture(today: () => string): ValidatorFn {
  return (control) => {
    const value = control.value;
    if (typeof value !== 'string' || value === '') {
      return null;
    }
    if (!DATE_PATTERN.test(value)) {
      return { date: true };
    }
    return value > today() ? { future: true } : null;
  };
}

export function isMinor(birthDate: unknown, today: string): boolean {
  return typeof birthDate === 'string' && DATE_PATTERN.test(birthDate) && birthDate <= today
    ? ageOn(birthDate, today) < ADULT_AGE
    : false;
}

/**
 * Group validator (RN-12): a minor needs a guardian with name and phone. The error says which
 * of the two is missing.
 */
export function guardianRequiredForMinor(today: () => string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    if (!isMinor(group.get('birthDate')?.value, today())) {
      return null;
    }
    const missing = (name: string) => {
      const value: unknown = group.get(name)?.value;
      return typeof value !== 'string' || value.trim() === '';
    };
    const name = missing('guardianName');
    const phone = missing('guardianPhone');
    return name || phone ? { guardianRequired: { name, phone } } : null;
  };
}
