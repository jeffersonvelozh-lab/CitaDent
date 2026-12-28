import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { Odontogram } from './odontogram.models';

@Injectable({ providedIn: 'root' })
export class OdontogramApi {
  private readonly http = inject(HttpClient);

  /** The current state and the whole history. Every role can read it. */
  get(patientId: string): Observable<Odontogram> {
    return this.http.get<Odontogram>(
      `${environment.apiUrl}/patients/${encodeURIComponent(patientId)}/odontogram`,
    );
  }
}
