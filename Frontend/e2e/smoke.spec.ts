import { expect, test } from '@playwright/test';

import { E2E } from './e2e-config';
import { choose, nextWeekday, signIn } from './helpers';

// The main path of the clinic in a real browser, against the real API and database: reception
// registers a patient, books and cancels an appointment; an admin opens the screens only they see.
test('reception books and cancels an appointment; admin manages catalogs and users', async ({
  page,
}) => {
  const suffix = Date.now().toString(36).toUpperCase();
  const passport = `E2E${suffix}`;
  const lastName = `E2E ${suffix}`;
  const patientName = `Prueba ${lastName}`;
  const day = nextWeekday();

  await test.step('reception signs in', async () => {
    await signIn(page, E2E.reception.email, E2E.demoPassword);
    await expect(page.getByText(E2E.reception.name)).toBeVisible();
  });

  await test.step('registers a patient', async () => {
    await page.goto('/pacientes/nuevo');
    await page.getByRole('radio', { name: 'Pasaporte' }).check();
    await page.getByLabel('Número de pasaporte').fill(passport);
    await page.getByLabel('Nombres').fill('Prueba');
    await page.getByLabel('Apellidos').fill(lastName);
    await page.getByLabel('Fecha de nacimiento').fill('1990-05-10');
    await page.getByLabel('Teléfono', { exact: true }).fill('0991234567');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Paciente guardado.')).toBeVisible();
  });

  await test.step('books an appointment in the first free slot', async () => {
    await page.goto('/agenda/nueva');
    await page.getByLabel('Buscar por nombre o documento').fill(passport);
    await page.getByRole('option', { name: new RegExp(patientName) }).click();
    await choose(page, 'Odontólogo', /Valeria Andrade/);
    await choose(page, 'Procedimiento', /.+/);
    await page.getByLabel('Día').fill(day);

    const slots = page.getByRole('group', { name: 'Horarios libres' }).getByRole('button');
    await slots.first().click();
    await expect(page.getByRole('region', { name: 'Resumen de la cita' })).toContainText(
      patientName,
    );
    await page.getByRole('button', { name: 'Agendar', exact: true }).click();

    await expect(page.getByText('Cita agendada.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible();
    await expect(page.getByRole('row', { name: new RegExp(patientName) })).toContainText(
      'Agendada',
    );
  });

  await test.step('cancels it with a reason', async () => {
    await page
      .getByRole('button', { name: new RegExp(`Acciones de la cita de ${patientName}`) })
      .click();
    await page.getByRole('menuitem', { name: 'Cancelar cita' }).click();
    const dialog = page.getByRole('dialog', { name: 'Cancelar cita' });
    await dialog
      .getByLabel('Motivo de la cancelación')
      .fill('Prueba de humo de extremo a extremo.');
    await dialog.getByRole('button', { name: 'Cancelar cita' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole('row', { name: new RegExp(patientName) })).toContainText(
      'Cancelada',
    );
  });

  await test.step('reception signs out', async () => {
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page.getByRole('button', { name: 'Ingresar' })).toBeVisible();
  });

  await test.step('admin opens catalogs and users', async () => {
    await signIn(page, E2E.admin.email, E2E.admin.password);

    await page.getByRole('link', { name: 'Catálogos' }).click();
    await page.getByRole('tab', { name: 'Odontólogos' }).click();
    await expect(page.getByRole('row', { name: /Valeria Andrade/ })).toBeVisible();

    await page.getByRole('link', { name: 'Usuarios' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Usuarios' })).toBeVisible();
    await expect(page.getByRole('row', { name: new RegExp(E2E.reception.name) })).toContainText(
      'Recepción',
    );
    await expect(page.getByRole('row', { name: new RegExp(E2E.admin.fullName) })).toContainText(
      'Tu cuenta',
    );
  });
});
