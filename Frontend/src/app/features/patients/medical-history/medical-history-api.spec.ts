import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { MedicalHistoryApi } from './medical-history-api';
import { MedicalHistoryRequest } from './medical-history.models';

describe('MedicalHistoryApi', () => {
  let api: MedicalHistoryApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(MedicalHistoryApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('gets the history of a patient', () => {
    api.get('p-1').subscribe();

    const call = backend.expectOne('/api/patients/p-1/medical-history');
    expect(call.request.method).toBe('GET');
    call.flush({});
  });

  it('saves the whole history', () => {
    const request: MedicalHistoryRequest = {
      bloodType: 'OPositive',
      allergies: null,
      medicalConditions: null,
      currentMedications: null,
      observations: null,
    };

    api.save('p-1', request).subscribe();

    const call = backend.expectOne('/api/patients/p-1/medical-history');
    expect(call.request.method).toBe('PUT');
    expect(call.request.body).toEqual(request);
    call.flush({});
  });
});
