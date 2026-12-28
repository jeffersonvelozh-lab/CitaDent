import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { OdontogramApi } from './odontogram-api';

describe('OdontogramApi', () => {
  it('gets the odontogram of a patient', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const backend = TestBed.inject(HttpTestingController);
    const odontogram = { patientId: 'p-1', current: [], history: [] };
    let result: unknown;

    TestBed.inject(OdontogramApi)
      .get('p-1')
      .subscribe((value) => (result = value));

    const call = backend.expectOne('/api/patients/p-1/odontogram');
    expect(call.request.method).toBe('GET');
    call.flush(odontogram);
    expect(result).toEqual(odontogram);
    backend.verify();
  });
});
