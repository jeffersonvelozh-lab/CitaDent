import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { PagedResult } from '../../../core/api/paged-result';
import { ClinicalNote, ClinicalNoteRequest, NOTES_PAGE_SIZE } from './clinical-notes.models';

@Injectable({ providedIn: 'root' })
export class ClinicalNotesApi {
  private readonly http = inject(HttpClient);

  /** The notes of every dentist, newest first. Only for dentists and admins (RN-15). */
  list(
    patientId: string,
    page: number,
    pageSize = NOTES_PAGE_SIZE,
  ): Observable<PagedResult<ClinicalNote>> {
    return this.http.get<PagedResult<ClinicalNote>>(this.url(patientId), {
      params: { page, pageSize },
    });
  }

  /** Adds a note, signed by the dentist who is signed in (only dentists). It cannot be undone. */
  add(patientId: string, request: ClinicalNoteRequest): Observable<ClinicalNote> {
    return this.http.post<ClinicalNote>(this.url(patientId), request);
  }

  private url(patientId: string): string {
    return `${environment.apiUrl}/patients/${encodeURIComponent(patientId)}/clinical-notes`;
  }
}
