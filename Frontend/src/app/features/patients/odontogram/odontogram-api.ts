import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { Odontogram, OdontogramEntry, OdontogramEntryRequest } from './odontogram.models';

@Injectable({ providedIn: 'root' })
export class OdontogramApi {
  private readonly http = inject(HttpClient);

  /** The current state and the whole history. Every role can read it. */
  get(patientId: string): Observable<Odontogram> {
    return this.http.get<Odontogram>(this.url(patientId));
  }

  /** Adds a change, signed by the dentist who is signed in (only dentists). It cannot be undone. */
  record(patientId: string, request: OdontogramEntryRequest): Observable<OdontogramEntry> {
    return this.http.post<OdontogramEntry>(`${this.url(patientId)}/entries`, request);
  }

  private url(patientId: string): string {
    return `${environment.apiUrl}/patients/${encodeURIComponent(patientId)}/odontogram`;
  }
}
