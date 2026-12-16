import { Component } from '@angular/core';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/** The catalogs, one tab each; every tab is a child route. */
@Component({
  selector: 'app-catalogs-page',
  imports: [MatTabsModule, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <h1>Catálogos</h1>

    <nav mat-tab-nav-bar [tabPanel]="panel" aria-label="Catálogos">
      @for (tab of tabs; track tab.path) {
        <a
          mat-tab-link
          [routerLink]="tab.path"
          routerLinkActive
          #active="routerLinkActive"
          [active]="active.isActive"
        >
          {{ tab.label }}
        </a>
      }
    </nav>

    <mat-tab-nav-panel #panel class="panel">
      <router-outlet />
    </mat-tab-nav-panel>
  `,
  styles: `
    .panel {
      display: block;
      padding-top: var(--space-4);
    }
  `,
})
export class CatalogsPage {
  protected readonly tabs = [
    { path: 'procedimientos', label: 'Procedimientos' },
    { path: 'sillones', label: 'Sillones' },
    { path: 'odontologos', label: 'Odontólogos' },
  ] as const;
}
