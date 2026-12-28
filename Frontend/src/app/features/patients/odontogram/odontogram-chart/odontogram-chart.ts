import { Component, computed, input, output } from '@angular/core';

import {
  CONDITIONS,
  ConditionTone,
  describeTooth,
  isRightSideTooth,
  isUpperTooth,
  OdontogramEntry,
  SURFACE_CONDITIONS,
  TOOTH_ROWS,
  ToothSurface,
  WHOLE_TOOTH_CONDITIONS,
  WholeToothCondition,
} from '../odontogram.models';

type Position = 'top' | 'right' | 'bottom' | 'left' | 'center';

interface Shape {
  readonly position: Position;
  readonly points: string;
  readonly x: number;
  readonly y: number;
}

/** The five faces of a tooth inside a 40 × 40 square. */
const SHAPES: readonly Shape[] = [
  { position: 'top', points: '0,0 40,0 28,12 12,12', x: 20, y: 6 },
  { position: 'right', points: '40,0 40,40 28,28 28,12', x: 34, y: 20 },
  { position: 'bottom', points: '0,40 40,40 28,28 12,28', x: 20, y: 34 },
  { position: 'left', points: '0,0 12,12 12,28 0,40', x: 6, y: 20 },
  { position: 'center', points: '12,12 28,12 28,28 12,28', x: 20, y: 20 },
];

interface FaceView extends Shape {
  readonly surface: ToothSurface;
  readonly symbol: string;
  readonly tone: ConditionTone | null;
}

interface ToothView {
  readonly number: number;
  readonly description: string;
  readonly whole: WholeToothCondition | null;
  readonly faces: readonly FaceView[];
}

/**
 * Which surface is drawn where: vestibular faces outwards (up on upper teeth, down on lower ones)
 * and mesial faces the midline, in the center of the chart.
 */
export function surfaceAt(tooth: number, position: Position): ToothSurface {
  switch (position) {
    case 'center':
      return 'Occlusal';
    case 'top':
      return isUpperTooth(tooth) ? 'Vestibular' : 'Lingual';
    case 'bottom':
      return isUpperTooth(tooth) ? 'Lingual' : 'Vestibular';
    case 'right':
      return isRightSideTooth(tooth) ? 'Mesial' : 'Distal';
    case 'left':
      return isRightSideTooth(tooth) ? 'Distal' : 'Mesial';
  }
}

/** Draws the current state of every tooth. Presentation only: the page decides what a click does. */
@Component({
  selector: 'app-odontogram-chart',
  templateUrl: './odontogram-chart.html',
  styleUrl: './odontogram-chart.scss',
})
export class OdontogramChart {
  readonly current = input.required<readonly OdontogramEntry[]>();
  readonly showPrimary = input(false);
  readonly selected = input<number | null>(null);
  readonly toothClick = output<number>();

  protected readonly rows = computed(() => {
    const current = this.current();
    return TOOTH_ROWS.filter((row) => this.showPrimary() || !row.primary).map((row) => ({
      label: row.label,
      quadrants: row.quadrants.map((teeth) => teeth.map((tooth) => toView(tooth, current))),
    }));
  });

  protected readonly surfaceLegend = SURFACE_CONDITIONS.map((condition) => CONDITIONS[condition]);
  protected readonly wholeLegend = WHOLE_TOOTH_CONDITIONS.map((condition) => CONDITIONS[condition]);
}

function toView(tooth: number, current: readonly OdontogramEntry[]): ToothView {
  const entries = current.filter((entry) => entry.tooth === tooth);
  const whole = entries.find((entry) => entry.surface === null);
  return {
    number: tooth,
    description: describeTooth(tooth, entries),
    whole: (whole?.condition as WholeToothCondition | undefined) ?? null,
    faces: SHAPES.map((shape) => {
      const surface = surfaceAt(tooth, shape.position);
      const entry = entries.find((candidate) => candidate.surface === surface);
      const info = entry ? CONDITIONS[entry.condition] : null;
      return { ...shape, surface, symbol: info?.symbol ?? '', tone: info?.tone ?? null };
    }),
  };
}
