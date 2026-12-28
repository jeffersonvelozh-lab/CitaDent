import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { OdontogramApi } from './odontogram-api';

describe('OdontogramApi', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('gets the odontogram of a patient', () => {
    const odontogram = { patientId: 'p-1', current: [], history: [] };
    let result: unknown;

    TestBed.inject(OdontogramApi)
      .get('p-1')
      .subscribe((value) => (result = value));

    const call = backend.expectOne('/api/patients/p-1/odontogram');
    expect(call.request.method).toBe('GET');
    call.flush(odontogram);
    expect(result).toEqual(odontogram);
  });

  it('records a change', () => {
    const request = { tooth: 16, surface: null, condition: 'Crown' } as const;

    TestBed.inject(OdontogramApi).record('p-1', request).subscribe();

    const call = backend.expectOne('/api/patients/p-1/odontogram/entries');
    expect(call.request.method).toBe('POST');
    expect(call.request.body).toEqual(request);
    call.flush({});
  });
});
