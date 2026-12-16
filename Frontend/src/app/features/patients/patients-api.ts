import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { PagedResult } from '../../core/api/paged-result';
import { Patient, PATIENTS_PAGE_SIZE, PatientSearch } from './patient.models';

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
    return this.http.get<Patient>(`${this.baseUrl}/${encodeURIComponent(id)}`);
  }
}
