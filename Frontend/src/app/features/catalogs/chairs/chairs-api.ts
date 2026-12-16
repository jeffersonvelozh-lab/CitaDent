import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { Chair, ChairRequest } from './chair.models';

@Injectable({ providedIn: 'root' })
export class ChairsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/chairs`;

  list(includeInactive = false): Observable<Chair[]> {
    const params = includeInactive ? new HttpParams().set('includeInactive', true) : undefined;
    return this.http.get<Chair[]>(this.baseUrl, { params });
  }

  create(request: ChairRequest): Observable<Chair> {
    return this.http.post<Chair>(this.baseUrl, request);
  }

  /** The name is the only thing a chair has to edit. */
  rename(id: string, request: ChairRequest): Observable<Chair> {
    return this.http.put<Chair>(this.url(id), request);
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
