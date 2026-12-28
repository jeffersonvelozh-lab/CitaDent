export type ToothSurface = 'Vestibular' | 'Lingual' | 'Mesial' | 'Distal' | 'Occlusal';

export type SurfaceCondition = 'Healthy' | 'Caries' | 'Restoration' | 'Sealant' | 'Fracture';
export type WholeToothCondition = 'Present' | 'Missing' | 'Crown' | 'ExtractionIndicated';
export type ToothCondition = SurfaceCondition | WholeToothCondition;

/** One change of the odontogram, as the API returns it. */
export interface OdontogramEntry {
  readonly id: string;
  /** FDI number. */
  readonly tooth: number;
  /** Null when the condition is of the whole tooth. */
  readonly surface: ToothSurface | null;
  readonly condition: ToothCondition;
  readonly dentistId: string;
  readonly dentistName: string;
  /** Instant with offset. */
  readonly recordedAt: string;
}

export interface Odontogram {
  readonly patientId: string;
  /** The entry in force of each surface and whole tooth. What was never recorded is absent. */
  readonly current: readonly OdontogramEntry[];
  /** Every entry, oldest first. */
  readonly history: readonly OdontogramEntry[];
}

/** Body of `POST /api/patients/{id}/odontogram/entries`: the API adds the dentist and the date. */
export interface OdontogramEntryRequest {
  readonly tooth: number;
  readonly surface: ToothSurface | null;
  readonly condition: ToothCondition;
}

/** Red for what needs attention, blue for what is already treated. */
export type ConditionTone = 'attention' | 'treated' | 'healthy' | 'neutral';

interface ConditionInfo {
  readonly label: string;
  /** How it reads after the name of the surface or the tooth: "oclusal con caries". */
  readonly phrase: string;
  /** Shown in the chart, so the meaning does not depend on the color. */
  readonly symbol: string;
  readonly tone: ConditionTone;
}

export const CONDITIONS: Readonly<Record<ToothCondition, ConditionInfo>> = {
  Healthy: { label: 'Sana', phrase: 'sana', symbol: '✓', tone: 'healthy' },
  Caries: { label: 'Caries', phrase: 'con caries', symbol: 'C', tone: 'attention' },
  Restoration: { label: 'Restauración', phrase: 'con restauración', symbol: 'R', tone: 'treated' },
  Sealant: { label: 'Sellante', phrase: 'con sellante', symbol: 'S', tone: 'treated' },
  Fracture: { label: 'Fractura', phrase: 'con fractura', symbol: 'F', tone: 'attention' },
  Present: { label: 'Presente', phrase: 'presente', symbol: '✓', tone: 'healthy' },
  Missing: { label: 'Ausente', phrase: 'ausente', symbol: '✕', tone: 'neutral' },
  Crown: { label: 'Corona', phrase: 'con corona', symbol: '○', tone: 'treated' },
  ExtractionIndicated: {
    label: 'Extracción indicada',
    phrase: 'con extracción indicada',
    symbol: '∥',
    tone: 'attention',
  },
};

export const SURFACE_CONDITIONS: readonly SurfaceCondition[] = [
  'Healthy',
  'Caries',
  'Fracture',
  'Restoration',
  'Sealant',
];
export const WHOLE_TOOTH_CONDITIONS: readonly WholeToothCondition[] = [
  'Present',
  'Missing',
  'Crown',
  'ExtractionIndicated',
];

export const SURFACES: readonly ToothSurface[] = [
  'Vestibular',
  'Lingual',
  'Mesial',
  'Distal',
  'Occlusal',
];

export interface ToothRow {
  readonly label: string;
  readonly primary: boolean;
  /** The two quadrants, left to right on the screen: the patient's right side comes first. */
  readonly quadrants: readonly (readonly number[])[];
}

/** The chart as the dentist sees the patient: the midline is in the center of each row. */
export const TOOTH_ROWS: readonly ToothRow[] = [
  {
    label: 'Permanentes superiores',
    primary: false,
    quadrants: [toMidline(1, 8), fromMidline(2, 8)],
  },
  {
    label: 'Temporales superiores',
    primary: true,
    quadrants: [toMidline(5, 5), fromMidline(6, 5)],
  },
  {
    label: 'Temporales inferiores',
    primary: true,
    quadrants: [toMidline(8, 5), fromMidline(7, 5)],
  },
  {
    label: 'Permanentes inferiores',
    primary: false,
    quadrants: [toMidline(4, 8), fromMidline(3, 8)],
  },
];

const ALL_TEETH: ReadonlySet<number> = new Set(TOOTH_ROWS.flatMap((row) => row.quadrants.flat()));

/** Same chart as the backend's `ToothNumber` (RN-13): 19, 20 or 56 do not exist. */
export function isTooth(value: number): boolean {
  return ALL_TEETH.has(value);
}

export function isPrimaryTooth(tooth: number): boolean {
  return quadrantOf(tooth) >= 5;
}

export function isUpperTooth(tooth: number): boolean {
  return [1, 2, 5, 6].includes(quadrantOf(tooth));
}

/** True on the patient's right side, which is drawn on the left of the screen. */
export function isRightSideTooth(tooth: number): boolean {
  return [1, 4, 5, 8].includes(quadrantOf(tooth));
}

/** The name dentists use: "palatina" on upper teeth, "incisal" on incisors and canines. */
export function surfaceLabel(tooth: number, surface: ToothSurface): string {
  switch (surface) {
    case 'Vestibular':
      return 'Vestibular';
    case 'Lingual':
      return isUpperTooth(tooth) ? 'Palatina' : 'Lingual';
    case 'Mesial':
      return 'Mesial';
    case 'Distal':
      return 'Distal';
    case 'Occlusal':
      return tooth % 10 <= 3 ? 'Incisal' : 'Oclusal';
  }
}

/** The name of a surface, or "Pieza completa" for the whole tooth (null). */
export function partLabel(tooth: number, surface: ToothSurface | null): string {
  return surface === null ? 'Pieza completa' : surfaceLabel(tooth, surface);
}

/** A condition in Spanish; null means that nothing was recorded, which is not "healthy". */
export function conditionLabel(condition: ToothCondition | null): string {
  return condition === null ? 'Sin registro' : CONDITIONS[condition].label;
}

/** A tooth in words, for its button: "Pieza 16: con corona, oclusal con caries". */
export function describeTooth(tooth: number, current: readonly OdontogramEntry[]): string {
  const entries = current.filter((entry) => entry.tooth === tooth);
  const whole = entries.filter((entry) => entry.surface === null);
  const parts = whole.map((entry) => CONDITIONS[entry.condition].phrase);
  for (const surface of SURFACES) {
    const entry = entries.find((candidate) => candidate.surface === surface);
    if (entry) {
      parts.push(
        `${surfaceLabel(tooth, surface).toLowerCase()} ${CONDITIONS[entry.condition].phrase}`,
      );
    }
  }
  return `Pieza ${tooth}: ${parts.length > 0 ? parts.join(', ') : 'sin registros'}`;
}

function quadrantOf(tooth: number): number {
  return Math.floor(tooth / 10);
}

function fromMidline(quadrant: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => quadrant * 10 + i + 1);
}

function toMidline(quadrant: number, count: number): number[] {
  return fromMidline(quadrant, count).reverse();
}
