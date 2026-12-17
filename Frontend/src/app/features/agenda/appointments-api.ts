import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  AgendaItem,
  Appointment,
  AvailableSlot,
  ScheduleAppointmentRequest,
} from './agenda.models';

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

  /**
   * The free starts, every 15 minutes, of the dentist for the procedure on a clinic day
   * (`yyyy-MM-dd`), each with its free chairs; past starts are left out. It reserves nothing.
   */
  availability(dentistId: string, procedureId: string, day: string): Observable<AvailableSlot[]> {
    const params = new HttpParams()
      .set('dentistId', dentistId)
      .set('procedureId', procedureId)
      .set('day', day);
    return this.http.get<AvailableSlot[]>(`${this.baseUrl}/availability`, { params });
  }

  /** Books an appointment; the API checks the rules again (RN-02, RN-03, RN-05, RN-06). */
  schedule(request: ScheduleAppointmentRequest): Observable<Appointment> {
    return this.http.post<Appointment>(this.baseUrl, request);
  }
}
