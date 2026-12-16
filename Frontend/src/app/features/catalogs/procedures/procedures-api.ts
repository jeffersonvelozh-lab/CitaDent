import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { Procedure, ProcedureRequest } from './procedure.models';

@Injectable({ providedIn: 'root' })
export class ProceduresApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/procedures`;

  list(includeInactive = false): Observable<Procedure[]> {
    const params = includeInactive ? new HttpParams().set('includeInactive', true) : undefined;
    return this.http.get<Procedure[]>(this.baseUrl, { params });
  }

  create(request: ProcedureRequest): Observable<Procedure> {
    return this.http.post<Procedure>(this.baseUrl, request);
  }

  update(id: string, request: ProcedureRequest): Observable<Procedure> {
    return this.http.put<Procedure>(this.url(id), request);
  }

  activate(id: string): Observable<void> {
    return this.http.post<void>(`${this.url(id)}/activate`, null);
  }

  deactivate(id: string): Observable<void> {
    return this.http.post<void>(`${this.url(id)}/deactivate`, null);
  }

  private url(id: string): string {
    return `${this.baseUrl}/${encodeURIComponent(id)}`;
  }
}
