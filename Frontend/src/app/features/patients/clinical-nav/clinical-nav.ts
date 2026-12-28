import { NgTemplateOutlet } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { AuthService } from '../../../core/auth/auth.service';

/**
 * The tabs of a patient's clinical pages, around the content of the current one. Reception only has
 * access to the odontogram, so it sees the content without tabs.
 */
@Component({
  selector: 'app-clinical-nav',
  imports: [MatTabsModule, NgTemplateOutlet, RouterLink, RouterLinkActive],
  template: `
    @if (hasTabs) {
      <nav mat-tab-nav-bar [tabPanel]="panel" aria-label="Clínica del paciente">
        @for (tab of tabs; track tab.path) {
          <a
            mat-tab-link
            [routerLink]="['/pacientes', patientId(), tab.path]"
            routerLinkActive
            #active="routerLinkActive"
            [active]="active.isActive"
          >
            {{ tab.label }}
          </a>
        }
      </nav>
      <mat-tab-nav-panel #panel class="panel">
        <ng-container [ngTemplateOutlet]="content" />
      </mat-tab-nav-panel>
    } @else {
      <ng-container [ngTemplateOutlet]="content" />
    }

    <ng-template #content><ng-content /></ng-template>
  `,
  styles: `
    .panel {
      display: block;
      padding-top: var(--space-4);
    }

    /* The three tabs fit on a phone, instead of hiding one behind the scroll arrows. */
    @media (max-width: 30rem) {
      nav a.mat-mdc-tab-link.mdc-tab {
        min-width: 0;
        padding-inline: var(--space-2);
      }
    }
  `,
})
export class ClinicalNav {
  readonly patientId = input.required<string>();

  protected readonly hasTabs = inject(AuthService).hasRole('Admin', 'Dentist');
  protected readonly tabs = [
    { path: 'odontograma', label: 'Odontograma' },
    { path: 'historia', label: 'Historia clínica' },
    { path: 'notas', label: 'Notas' },
  ] as const;
}
