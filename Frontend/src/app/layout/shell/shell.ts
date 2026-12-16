import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { Role, ROLE_LABELS } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';

interface NavItem {
  readonly path: string;
  readonly label: string;
  /** Roles that see the link; every role when missing. */
  readonly roles?: readonly Role[];
}

const NAV_ITEMS: readonly NavItem[] = [
  { path: '/agenda', label: 'Agenda' },
  { path: '/pacientes', label: 'Pacientes' },
  { path: '/catalogos', label: 'Catálogos' },
  { path: '/usuarios', label: 'Usuarios', roles: ['Admin'] },
];

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly session = this.auth.session;
  protected readonly roleLabel = computed(() => {
    const session = this.session();
    return session ? ROLE_LABELS[session.role] : '';
  });
  protected readonly navItems = computed(() => {
    const role = this.session()?.role;
    return NAV_ITEMS.filter(
      (item) => !item.roles || (role !== undefined && item.roles.includes(role)),
    );
  });

  protected logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }
}
