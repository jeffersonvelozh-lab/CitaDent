import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ClinicalNotesApi } from './clinical-notes-api';

describe('ClinicalNotesApi', () => {
  let api: ClinicalNotesApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ClinicalNotesApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('lists a page of the notes of a patient', () => {
    api.list('p-1', 2).subscribe();

    const call = backend.expectOne('/api/patients/p-1/clinical-notes?page=2&pageSize=20');
    expect(call.request.method).toBe('GET');
    call.flush({});
  });

  it.each([{ text: 'Control' }, { text: 'Control', appointmentId: 'a-1' }])(
    'adds %j',
    (request) => {
      api.add('p-1', request).subscribe();

      const call = backend.expectOne('/api/patients/p-1/clinical-notes');
      expect(call.request.method).toBe('POST');
      expect(call.request.body).toEqual(request);
      call.flush({});
    },
  );
});
