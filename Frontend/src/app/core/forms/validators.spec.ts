import { FormControl } from '@angular/forms';

import { accountEmail, integer, maxDecimals, requiredText } from './validators';

describe('form validators', () => {
  it('treats blank text as missing', () => {
    expect(requiredText(new FormControl('   '))).toEqual({ required: true });
    expect(requiredText(new FormControl(' Ana '))).toBeNull();
  });

  it.each([
    [30, null],
    [0, null],
    [null, null],
    [30.5, { integer: true }],
  ])('integer(%s) gives %j', (value, errors) => {
    expect(integer(new FormControl(value))).toEqual(errors);
  });

  it.each([
    [25, null],
    [25.5, null],
    // Floating-point noise (0.30000000000000004) still counts as two decimals.
    [0.1 + 0.2, null],
    [19.99, null],
    [1234567.89, null],
    [10.005, { maxDecimals: { digits: 2 } }],
    [null, null],
  ])('maxDecimals(2) on %s gives %j', (value, errors) => {
    expect(maxDecimals(2)(new FormControl(value))).toEqual(errors);
  });

  describe('accountEmail', () => {
    it.each(['valeria@clinica.ec', ' Valeria.Ruiz@sub.clinica.ec ', '', '   '])(
      'accepts %j',
      (value) => {
        expect(accountEmail(new FormControl(value))).toBeNull();
      },
    );

    it.each([
      'valeria',
      '@clinica.ec',
      'valeria@clinica',
      'valeria@.ec',
      'valeria@clinica.',
      'va@leria@clinica.ec',
      'vale ria@clinica.ec',
    ])('rejects %j like the backend', (value) => {
      expect(accountEmail(new FormControl(value))).toEqual({ email: true });
    });
  });
});
