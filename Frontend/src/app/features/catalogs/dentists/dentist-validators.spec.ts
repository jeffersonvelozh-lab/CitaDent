import { FormControl } from '@angular/forms';

import { accountEmail } from './dentist-validators';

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
