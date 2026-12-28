import { Routes } from '@angular/router';

import { authGuard, guestGuard, roleGuard } from './core/auth/auth.guards';
import { Shell } from './layout/shell/shell';
import { unsavedChangesGuard } from './shared/unsaved-changes/unsaved-changes.guard';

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
        path: 'agenda/nueva',
        title: 'Agendar cita · CitaDent',
        canActivate: [roleGuard('Admin', 'Reception')],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./features/agenda/schedule-appointment-page/schedule-appointment-page').then(
            (m) => m.ScheduleAppointmentPage,
          ),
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
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./features/patients/patient-form-page/patient-form-page').then(
            (m) => m.PatientFormPage,
          ),
      },
      {
        path: 'pacientes/:id',
        title: 'Editar paciente · CitaDent',
        canActivate: [roleGuard('Admin', 'Reception')],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./features/patients/patient-form-page/patient-form-page').then(
            (m) => m.PatientFormPage,
          ),
      },
      {
        path: 'pacientes/:id/odontograma',
        title: 'Odontograma · CitaDent',
        loadComponent: () =>
          import('./features/patients/odontogram/odontogram-page/odontogram-page').then(
            (m) => m.OdontogramPage,
          ),
      },
      {
        path: 'pacientes/:id/historia',
        title: 'Historia clínica · CitaDent',
        canActivate: [roleGuard('Admin', 'Dentist')],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./features/patients/medical-history/medical-history-page/medical-history-page').then(
            (m) => m.MedicalHistoryPage,
          ),
      },
      {
        path: 'pacientes/:id/notas',
        title: 'Notas clínicas · CitaDent',
        canActivate: [roleGuard('Admin', 'Dentist')],
        canDeactivate: [unsavedChangesGuard],
        loadComponent: () =>
          import('./features/patients/clinical-notes/clinical-notes-page/clinical-notes-page').then(
            (m) => m.ClinicalNotesPage,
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
            loadComponent: () =>
              import('./features/catalogs/chairs/chairs-page/chairs-page').then(
                (m) => m.ChairsPage,
              ),
          },
          {
            path: 'odontologos',
            title: 'Odontólogos · CitaDent',
            loadComponent: () =>
              import('./features/catalogs/dentists/dentists-page/dentists-page').then(
                (m) => m.DentistsPage,
              ),
          },
          {
            path: 'odontologos/nuevo',
            title: 'Nuevo odontólogo · CitaDent',
            canActivate: [roleGuard('Admin')],
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () =>
              import('./features/catalogs/dentists/dentist-form-page/dentist-form-page').then(
                (m) => m.DentistFormPage,
              ),
          },
          {
            path: 'odontologos/:id/horario',
            title: 'Horario del odontólogo · CitaDent',
            canActivate: [roleGuard('Admin')],
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () =>
              import('./features/catalogs/dentists/dentist-schedule-page/dentist-schedule-page').then(
                (m) => m.DentistSchedulePage,
              ),
          },
          {
            path: 'odontologos/:id',
            title: 'Editar odontólogo · CitaDent',
            canActivate: [roleGuard('Admin')],
            canDeactivate: [unsavedChangesGuard],
            loadComponent: () =>
              import('./features/catalogs/dentists/dentist-form-page/dentist-form-page').then(
                (m) => m.DentistFormPage,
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
