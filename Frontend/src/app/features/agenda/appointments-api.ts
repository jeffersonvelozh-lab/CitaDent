import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AgendaItem } from './agenda.models';

@Injectable({ providedIn: 'root' })
export class AppointmentsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/appointments`;

  /**
   * The appointments, in every state, that overlap the clinic days `from` to `to` (`yyyy-MM-dd`,
   * both included, at most 31 days), ordered by start; only one dentist's if `dentistId` is given.
   */
  list(from: string, to: string, dentistId?: string | null): Observable<AgendaItem[]> {
    let params = new HttpParams().set('from', from).set('to', to);
    if (dentistId) {
      params = params.set('dentistId', dentistId);
    }
    return this.http.get<AgendaItem[]>(this.baseUrl, { params });
  }
}
