import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, pairwise } from 'rxjs';

import { LOGOUT_NAVIGATION } from '../../core/auth/auth.guards';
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

/** The URL without its query string and fragment. */
const pathOf = (url: string) => url.split(/[?#]/, 1)[0];

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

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

  constructor() {
    // A new page moves the focus to its heading, so keyboard and screen reader users start there
    // instead of on the link they used. Changes of the query string only (search, day, filters)
    // keep the focus where it is. The first page keeps the browser's focus, for the skip link.
    const injector = inject(Injector);
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        map((event) => pathOf(event.urlAfterRedirects)),
        pairwise(),
        filter(([previous, current]) => previous !== current),
        takeUntilDestroyed(),
      )
      .subscribe(() => afterNextRender({ read: () => this.focusPage() }, { injector }));
  }

  /** Leaves the page first, so a form with unsaved changes can still keep the user here. */
  protected logout(): void {
    void this.router.navigateByUrl('/login', { info: LOGOUT_NAVIGATION }).then((left) => {
      if (left) {
        this.auth.logout();
      }
    });
  }

  private focusPage(): void {
    const main = this.main().nativeElement;
    const heading = main.querySelector<HTMLElement>('h1');
    if (heading === null) {
      main.focus();
      return;
    }
    if (!heading.hasAttribute('tabindex')) {
      heading.setAttribute('tabindex', '-1');
    }
    heading.focus();
  }
}
