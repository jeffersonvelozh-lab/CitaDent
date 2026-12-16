import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { PagedResult } from '../../core/api/paged-result';
import { Patient, PatientRequest, PATIENTS_PAGE_SIZE, PatientSearch } from './patient.models';

@Injectable({ providedIn: 'root' })
export class PatientsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/patients`;

  search(search: PatientSearch, pageSize = PATIENTS_PAGE_SIZE): Observable<PagedResult<Patient>> {
    let params = new HttpParams().set('page', search.page).set('pageSize', pageSize);
    const term = search.term.trim();
    if (term) {
      params = params.set('term', term);
    }
    if (search.includeInactive) {
      params = params.set('includeInactive', true);
    }
    return this.http.get<PagedResult<Patient>>(this.baseUrl, { params });
  }

  get(id: string): Observable<Patient> {
    return this.http.get<Patient>(this.url(id));
  }

  create(request: PatientRequest): Observable<Patient> {
    return this.http.post<Patient>(this.baseUrl, request);
  }

  /** Replaces every field: optional fields sent as null are cleared. */
  update(id: string, request: PatientRequest): Observable<Patient> {
    return this.http.put<Patient>(this.url(id), request);
  }

  activate(id: string): Observable<void> {
    return this.http.post<void>(`${this.url(id)}/activate`, null);
  }

  /** Patients are never deleted, only deactivated (RN-11). */
  deactivate(id: string): Observable<void> {
    return this.http.post<void>(`${this.url(id)}/deactivate`, null);
  }

  private url(id: string): string {
    return `${this.baseUrl}/${encodeURIComponent(id)}`;
  }
}
