import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { CreateUserRequest, StaffRole, User, UserListFilter } from './user.models';

/**
 * `/api/users`, only for admins. Dentist accounts are created, renamed and activated through their
 * dentist record; here they can get a new email or password.
 */
@Injectable({ providedIn: 'root' })
export class UsersApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/users`;

  list(filter: UserListFilter = {}): Observable<User[]> {
    let params = new HttpParams();
    if (filter.includeInactive) {
      params = params.set('includeInactive', true);
    }
    if (filter.role) {
      params = params.set('role', filter.role);
    }
    return this.http.get<User[]>(this.baseUrl, { params });
  }

  create(request: CreateUserRequest): Observable<User> {
    return this.http.post<User>(this.baseUrl, request);
  }

  changeEmail(id: string, email: string): Observable<User> {
    return this.http.put<User>(`${this.url(id)}/email`, { email });
  }

  changeFullName(id: string, fullName: string): Observable<User> {
    return this.http.put<User>(`${this.url(id)}/full-name`, { fullName });
  }

  resetPassword(id: string, password: string): Observable<void> {
    return this.http.put<void>(`${this.url(id)}/password`, { password });
  }

  changeRole(id: string, role: StaffRole): Observable<User> {
    return this.http.put<User>(`${this.url(id)}/role`, { role });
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
