import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import {
  Dentist,
  RegisterDentistRequest,
  UpdateDentistRequest,
  WorkingHoursRequest,
} from './dentist.models';

@Injectable({ providedIn: 'root' })
export class DentistsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/dentists`;

  list(includeInactive = false): Observable<Dentist[]> {
    const params = includeInactive ? new HttpParams().set('includeInactive', true) : undefined;
    return this.http.get<Dentist[]>(this.baseUrl, { params });
  }

  get(id: string): Observable<Dentist> {
    return this.http.get<Dentist>(this.url(id));
  }

  /** Creates the dentist together with their user account (role Dentist). */
  register(request: RegisterDentistRequest): Observable<Dentist> {
    return this.http.post<Dentist>(this.baseUrl, request);
  }

  /** Replaces the professional data; the email and the password are changed in Users. */
  update(id: string, request: UpdateDentistRequest): Observable<Dentist> {
    return this.http.put<Dentist>(this.url(id), request);
  }

  /** Replaces the whole weekly schedule; an empty list leaves the dentist without one. */
  setSchedule(id: string, hours: readonly WorkingHoursRequest[]): Observable<Dentist> {
    return this.http.put<Dentist>(`${this.url(id)}/schedule`, hours);
  }

  /** Also activates the dentist's user account. */
  activate(id: string): Observable<void> {
    return this.http.post<void>(`${this.url(id)}/activate`, null);
  }

  /** Also deactivates the dentist's user account: they can no longer sign in. */
  deactivate(id: string): Observable<void> {
    return this.http.post<void>(`${this.url(id)}/deactivate`, null);
  }

  private url(id: string): string {
    return `${this.baseUrl}/${encodeURIComponent(id)}`;
  }
}
