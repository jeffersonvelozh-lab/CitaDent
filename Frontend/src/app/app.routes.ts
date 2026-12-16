import { Routes } from '@angular/router';

import { authGuard, guestGuard, roleGuard } from './core/auth/auth.guards';
import { Shell } from './layout/shell/shell';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Iniciar sesión · CitaDent',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login-page/login-page').then((m) => m.LoginPage),
  },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'agenda' },
      {
        path: 'agenda',
        title: 'Agenda · CitaDent',
        loadComponent: () =>
          import('./features/agenda/agenda-page/agenda-page').then((m) => m.AgendaPage),
      },
      {
        path: 'pacientes',
        title: 'Pacientes · CitaDent',
        loadComponent: () =>
          import('./features/patients/patients-page/patients-page').then((m) => m.PatientsPage),
      },
      {
        path: 'pacientes/nuevo',
        title: 'Nuevo paciente · CitaDent',
        canActivate: [roleGuard('Admin', 'Reception')],
        loadComponent: () =>
          import('./features/patients/patient-form-page/patient-form-page').then(
            (m) => m.PatientFormPage,
          ),
      },
      {
        path: 'pacientes/:id',
        title: 'Editar paciente · CitaDent',
        canActivate: [roleGuard('Admin', 'Reception')],
        loadComponent: () =>
          import('./features/patients/patient-form-page/patient-form-page').then(
            (m) => m.PatientFormPage,
          ),
      },
      {
        path: 'catalogos',
        loadComponent: () =>
          import('./features/catalogs/catalogs-page/catalogs-page').then((m) => m.CatalogsPage),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'procedimientos' },
          {
            path: 'procedimientos',
            title: 'Procedimientos · CitaDent',
            loadComponent: () =>
              import('./features/catalogs/procedures/procedures-page/procedures-page').then(
                (m) => m.ProceduresPage,
              ),
          },
          {
            path: 'sillones',
            title: 'Sillones · CitaDent',
            data: { what: 'la lista de sillones' },
            loadComponent: () =>
              import('./features/catalogs/catalog-placeholder/catalog-placeholder').then(
                (m) => m.CatalogPlaceholder,
              ),
          },
          {
            path: 'odontologos',
            title: 'Odontólogos · CitaDent',
            data: { what: 'la lista de odontólogos y sus horarios' },
            loadComponent: () =>
              import('./features/catalogs/catalog-placeholder/catalog-placeholder').then(
                (m) => m.CatalogPlaceholder,
              ),
          },
        ],
      },
      {
        path: 'usuarios',
        title: 'Usuarios · CitaDent',
        canActivate: [roleGuard('Admin')],
        loadComponent: () =>
          import('./features/users/users-page/users-page').then((m) => m.UsersPage),
      },
      {
        path: '**',
        title: 'Página no encontrada · CitaDent',
        loadComponent: () =>
          import('./shared/not-found-page/not-found-page').then((m) => m.NotFoundPage),
      },
    ],
  },
];
