import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { MedicalHistory, MedicalHistoryRequest } from './medical-history.models';

@Injectable({ providedIn: 'root' })
export class MedicalHistoryApi {
  private readonly http = inject(HttpClient);

  /** Only for dentists and admins. A patient without a history gets one with every field null. */
  get(patientId: string): Observable<MedicalHistory> {
    return this.http.get<MedicalHistory>(this.url(patientId));
  }

  /** Replaces the whole history (only dentists): fields sent as null are cleared. */
  save(patientId: string, request: MedicalHistoryRequest): Observable<MedicalHistory> {
    return this.http.put<MedicalHistory>(this.url(patientId), request);
  }

  private url(patientId: string): string {
    return `${environment.apiUrl}/patients/${encodeURIComponent(patientId)}/medical-history`;
  }
}
