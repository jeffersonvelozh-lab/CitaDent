import { Routes } from '@angular/router';

import { Shell } from './layout/shell/shell';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Iniciar sesión · CitaDent',
    loadComponent: () => import('./features/auth/login-page/login-page').then((m) => m.LoginPage),
  },
  {
    path: '',
    component: Shell,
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
        path: 'catalogos',
        title: 'Catálogos · CitaDent',
        loadComponent: () =>
          import('./features/catalogs/catalogs-page/catalogs-page').then((m) => m.CatalogsPage),
      },
      {
        path: 'usuarios',
        title: 'Usuarios · CitaDent',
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
