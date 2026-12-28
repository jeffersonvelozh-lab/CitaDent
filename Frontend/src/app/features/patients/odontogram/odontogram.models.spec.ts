import {
  describeTooth,
  isPrimaryTooth,
  isTooth,
  OdontogramEntry,
  surfaceLabel,
  TOOTH_ROWS,
} from './odontogram.models';

const entry = (overrides: Partial<OdontogramEntry>): OdontogramEntry => ({
  id: crypto.randomUUID(),
  tooth: 16,
  surface: 'Occlusal',
  condition: 'Caries',
  dentistId: 'd-1',
  dentistName: 'Carla Mora',
  recordedAt: '2026-12-28T15:00:00Z',
  ...overrides,
});

describe('odontogram models', () => {
  it('orders the teeth as in a dental chart, with the midline in the center', () => {
    expect(TOOTH_ROWS.map((row) => row.quadrants)).toEqual([
      [
        [18, 17, 16, 15, 14, 13, 12, 11],
        [21, 22, 23, 24, 25, 26, 27, 28],
      ],
      [
        [55, 54, 53, 52, 51],
        [61, 62, 63, 64, 65],
      ],
      [
        [85, 84, 83, 82, 81],
        [71, 72, 73, 74, 75],
      ],
      [
        [48, 47, 46, 45, 44, 43, 42, 41],
        [31, 32, 33, 34, 35, 36, 37, 38],
      ],
    ]);
  });

  it('accepts only the 52 teeth of the FDI chart (RN-13)', () => {
    const teeth = Array.from({ length: 200 }, (_, i) => i).filter(isTooth);

    expect(teeth).toHaveLength(52);
    for (const invalid of [0, 10, 19, 20, 49, 56, 86, 16.5, Number.NaN]) {
      expect(isTooth(invalid)).toBe(false);
    }
  });

  it('tells primary teeth from permanent ones', () => {
    expect([11, 48].map(isPrimaryTooth)).toEqual([false, false]);
    expect([51, 85].map(isPrimaryTooth)).toEqual([true, true]);
  });

  it.each([
    [16, 'Palatina', 'Oclusal'],
    [23, 'Palatina', 'Incisal'],
    [36, 'Lingual', 'Oclusal'],
    [41, 'Lingual', 'Incisal'],
    [54, 'Palatina', 'Oclusal'],
    [71, 'Lingual', 'Incisal'],
  ])('names the surfaces of tooth %i', (tooth, lingual, occlusal) => {
    expect(surfaceLabel(tooth, 'Lingual')).toBe(lingual);
    expect(surfaceLabel(tooth, 'Occlusal')).toBe(occlusal);
    expect(surfaceLabel(tooth, 'Vestibular')).toBe('Vestibular');
  });

  it('describes a tooth in words, with the whole tooth first', () => {
    const current = [
      entry({ surface: 'Occlusal', condition: 'Caries' }),
      entry({ surface: 'Lingual', condition: 'Healthy' }),
      entry({ surface: null, condition: 'Crown' }),
      entry({ tooth: 26, condition: 'Fracture' }),
    ];

    expect(describeTooth(16, current)).toBe(
      'Pieza 16: con corona, palatina sana, oclusal con caries',
    );
    expect(describeTooth(11, current)).toBe('Pieza 11: sin registros');
  });
});
