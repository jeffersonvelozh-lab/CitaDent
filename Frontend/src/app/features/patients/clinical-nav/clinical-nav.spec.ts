import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Role } from '../../../core/auth/auth.models';
import { fakeSession, storeSession } from '../../../core/auth/auth.testing';
import { ClinicalNav } from './clinical-nav';

@Component({
  imports: [ClinicalNav],
  template: `<app-clinical-nav patientId="p-1"><p class="content">Contenido</p></app-clinical-nav>`,
})
class Host {}

describe('ClinicalNav', () => {
  const open = async (role: Role) => {
    sessionStorage.clear();
    storeSession(fakeSession(role));
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'pacientes/:id/historia', component: Host }])],
    });
    const harness = await RouterTestingHarness.create('/pacientes/p-1/historia');
    await harness.fixture.whenStable();
    return harness.fixture.nativeElement as HTMLElement;
  };

  it.each(['Admin', 'Dentist'] as const)('links the clinical pages for %s', async (role) => {
    const element = await open(role);

    const links = Array.from(element.querySelectorAll('nav a'), (a) => [
      a.textContent?.trim(),
      a.getAttribute('href'),
      a.getAttribute('aria-selected'),
    ]);
    expect(links).toEqual([
      ['Odontograma', '/pacientes/p-1/odontograma', 'false'],
      ['Historia clínica', '/pacientes/p-1/historia', 'true'],
      ['Notas', '/pacientes/p-1/notas', 'false'],
    ]);
    expect(element.querySelectorAll('.content')).toHaveLength(1);
  });

  it('shows reception only the content', async () => {
    const element = await open('Reception');

    expect(element.querySelector('nav')).toBeNull();
    expect(element.querySelectorAll('.content')).toHaveLength(1);
  });
});
