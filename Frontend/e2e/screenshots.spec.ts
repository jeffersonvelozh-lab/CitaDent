import { resolve } from 'node:path';

import { APIRequestContext, expect, Page, test } from '@playwright/test';

import { E2E } from './e2e-config';
import { choose, nextWeekday, signIn } from './helpers';

// The README screenshots, taken from the fictitious demo data of a fresh e2e database. Run them
// with `npm run capturas`; they are written to docs/capturas/.
const folder = resolve(__dirname, '../../docs/capturas');
const day = nextWeekday();
const dentistEmail = 'valeria.demo@citadent.test';

interface Named {
  readonly id: string;
  readonly firstName?: string;
  readonly name?: string;
}

async function shoot(page: Page, name: string, fullPage = false): Promise<void> {
  // Let progress bars and snack bars go, and move the pointer off any button, before the picture.
  await expect(page.locator('mat-progress-bar')).toHaveCount(0);
  await expect(page.locator('mat-snack-bar-container')).toHaveCount(0, { timeout: 8_000 });
  await page.mouse.move(0, 799);
  await page.screenshot({ path: resolve(folder, `${name}.png`), animations: 'disabled', fullPage });
}

/** Books a morning of appointments for Valeria through the API, so the agenda has something. */
async function bookDemoAppointments(request: APIRequestContext): Promise<void> {
  const api = `http://localhost:${E2E.apiPort}/api`;
  const login = await request.post(`${api}/auth/login`, {
    data: { email: E2E.reception.email, password: E2E.demoPassword },
  });
  expect(login.ok()).toBe(true);
  const headers = { Authorization: `Bearer ${(await login.json()).accessToken}` };
  const get = async <T>(path: string): Promise<T> => {
    const response = await request.get(`${api}${path}`, { headers });
    expect(response.ok()).toBe(true);
    return (await response.json()) as T;
  };

  const patients = (await get<{ items: Named[] }>('/patients?pageSize=10')).items;
  const dentists = await get<Named[]>('/dentists');
  const procedures = await get<Named[]>('/procedures');
  const valeria = dentists.find((d) => d.firstName === 'Valeria')!;

  const booked: string[] = [];
  for (let i = 0; i < 5; i++) {
    const procedure = procedures[i % procedures.length];
    const slots = await get<{ startsAt: string; freeChairs: Named[] }[]>(
      `/appointments/availability?dentistId=${valeria.id}&procedureId=${procedure.id}&day=${day}`,
    );
    // Leave a gap after each appointment, as in a real morning.
    const slot = slots[Math.min(i === 0 ? 0 : 2, slots.length - 1)];
    const response = await request.post(`${api}/appointments`, {
      headers,
      data: {
        patientId: patients[i].id,
        dentistId: valeria.id,
        chairId: slot.freeChairs[0].id,
        procedureId: procedure.id,
        startsAt: slot.startsAt,
      },
    });
    expect(response.status()).toBe(201);
    booked.push(((await response.json()) as Named).id);
  }

  const cancel = await request.post(`${api}/appointments/${booked[3]}/cancel`, {
    headers,
    data: { reason: 'El paciente pidió otra fecha.' },
  });
  expect(cancel.ok()).toBe(true);
}

/** Fills the odontogram and the history of Gabriela through the API, signed by Valeria. */
async function recordClinicalData(request: APIRequestContext): Promise<void> {
  const api = `http://localhost:${E2E.apiPort}/api`;
  const login = await request.post(`${api}/auth/login`, {
    data: { email: dentistEmail, password: E2E.demoPassword },
  });
  expect(login.ok()).toBe(true);
  const headers = { Authorization: `Bearer ${(await login.json()).accessToken}` };
  const found = await request.get(`${api}/patients?term=Gabriela`, { headers });
  const patient = `${api}/patients/${((await found.json()) as { items: Named[] }).items[0].id}`;

  const changes = [
    { tooth: 16, surface: 'Occlusal', condition: 'Caries' },
    { tooth: 16, surface: 'Occlusal', condition: 'Restoration' },
    { tooth: 16, surface: 'Mesial', condition: 'Caries' },
    { tooth: 11, surface: 'Occlusal', condition: 'Fracture' },
    { tooth: 26, surface: 'Occlusal', condition: 'Sealant' },
    { tooth: 28, surface: null, condition: 'Missing' },
    { tooth: 36, surface: null, condition: 'Crown' },
    { tooth: 48, surface: null, condition: 'ExtractionIndicated' },
  ];
  for (const data of changes) {
    const response = await request.post(`${patient}/odontogram/entries`, { headers, data });
    expect(response.status()).toBe(201);
  }

  const history = await request.put(`${patient}/medical-history`, {
    headers,
    data: {
      bloodType: 'OPositive',
      allergies: 'Penicilina',
      medicalConditions: 'Hipertensión controlada.',
      currentMedications: 'Losartán 50 mg, una vez al día.',
      observations: 'Prefiere citas por la mañana.',
    },
  });
  expect(history.ok()).toBe(true);
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  await bookDemoAppointments(request);
  await recordClinicalData(request);
});

test('reception screens', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Ingresar' })).toBeVisible();
  await shoot(page, 'login');

  await signIn(page, E2E.reception.email, E2E.demoPassword);
  await page.goto(`/agenda?fecha=${day}`);
  await expect(page.getByRole('row', { name: /Cancelada/ })).toBeVisible();
  await shoot(page, 'agenda-dia');

  await page.getByRole('radio', { name: 'Semana' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible();
  await shoot(page, 'agenda-semana');

  await page.goto('/agenda/nueva');
  await page.getByLabel('Buscar por nombre o documento').fill('Gabriela');
  await page
    .getByRole('option', { name: /Gabriela/ })
    .first()
    .click();
  await choose(page, 'Odontólogo', /Valeria Andrade/);
  await choose(page, 'Procedimiento', /.+/);
  await page.getByLabel('Día').fill(day);
  await page.getByRole('group', { name: 'Horarios libres' }).getByRole('button').nth(1).click();
  await expect(page.getByRole('region', { name: 'Resumen de la cita' })).toBeVisible();
  await shoot(page, 'agendar-cita', true);

  await page.goto('/pacientes');
  await page.getByRole('link', { name: /^Gabriela/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Editar paciente' })).toBeVisible();
  await shoot(page, 'paciente');
});

test('dentist screens', async ({ page }) => {
  await signIn(page, dentistEmail, E2E.demoPassword);
  await page.goto('/pacientes');
  await page.getByRole('link', { name: /Odontograma de Gabriela/ }).click();
  await page.getByRole('button', { name: /^Pieza 16/ }).click();
  await expect(page.getByRole('heading', { name: 'Pieza 16' })).toBeVisible();
  await shoot(page, 'odontograma', true);

  await page.getByRole('tab', { name: 'Historia clínica' }).click();
  await expect(page.getByText('Penicilina')).toBeVisible();
  await shoot(page, 'historia-clinica', true);
});

test('admin screens', async ({ page }) => {
  await signIn(page, E2E.admin.email, E2E.admin.password);

  await page.goto('/catalogos/odontologos');
  await page
    .getByRole('row', { name: /Valeria Andrade/ })
    .getByRole('link', { name: /^Horario de/ })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await shoot(page, 'horario-odontologo');

  await page.goto('/usuarios?inactivos=1');
  await expect(page.getByRole('row', { name: new RegExp(E2E.reception.name) })).toBeVisible();
  await shoot(page, 'usuarios');
});
