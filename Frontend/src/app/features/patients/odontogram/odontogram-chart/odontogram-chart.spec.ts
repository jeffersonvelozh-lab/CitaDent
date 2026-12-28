import { TestBed } from '@angular/core/testing';

import { OdontogramEntry, ToothCondition, ToothSurface } from '../odontogram.models';
import { OdontogramChart, surfaceAt } from './odontogram-chart';

const entry = (
  tooth: number,
  surface: ToothSurface | null,
  condition: ToothCondition,
): OdontogramEntry => ({
  id: crypto.randomUUID(),
  tooth,
  surface,
  condition,
  dentistId: 'd-1',
  dentistName: 'Carla Mora',
  recordedAt: '2026-12-28T15:00:00Z',
});

describe('surfaceAt', () => {
  // One tooth per quadrant: vestibular outwards, mesial towards the midline.
  it.each([
    [16, 'Vestibular', 'Mesial', 'Lingual', 'Distal'],
    [26, 'Vestibular', 'Distal', 'Lingual', 'Mesial'],
    [36, 'Lingual', 'Distal', 'Vestibular', 'Mesial'],
    [46, 'Lingual', 'Mesial', 'Vestibular', 'Distal'],
    [54, 'Vestibular', 'Mesial', 'Lingual', 'Distal'],
    [64, 'Vestibular', 'Distal', 'Lingual', 'Mesial'],
    [74, 'Lingual', 'Distal', 'Vestibular', 'Mesial'],
    [84, 'Lingual', 'Mesial', 'Vestibular', 'Distal'],
  ])('places the surfaces of tooth %i', (tooth, top, right, bottom, left) => {
    expect(surfaceAt(tooth, 'top')).toBe(top);
    expect(surfaceAt(tooth, 'right')).toBe(right);
    expect(surfaceAt(tooth, 'bottom')).toBe(bottom);
    expect(surfaceAt(tooth, 'left')).toBe(left);
    expect(surfaceAt(tooth, 'center')).toBe('Occlusal');
  });
});

describe('OdontogramChart', () => {
  const render = async (
    inputs: { current?: OdontogramEntry[]; showPrimary?: boolean; selected?: number } = {},
  ) => {
    const fixture = TestBed.createComponent(OdontogramChart);
    fixture.componentRef.setInput('current', inputs.current ?? []);
    fixture.componentRef.setInput('showPrimary', inputs.showPrimary ?? false);
    fixture.componentRef.setInput('selected', inputs.selected ?? null);
    await fixture.whenStable();
    return fixture;
  };
  const tooth = (element: HTMLElement, number: number) =>
    element.querySelector<HTMLButtonElement>(`button[data-tooth="${number}"]`)!;

  it('draws the 32 permanent teeth, and the 20 primary ones when asked', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('button')).toHaveLength(32);

    fixture.componentRef.setInput('showPrimary', true);
    await fixture.whenStable();

    expect(element.querySelectorAll('button')).toHaveLength(52);
  });

  it('marks each recorded surface with a color and a symbol, and leaves the rest blank', async () => {
    const element = (
      await render({
        current: [
          entry(16, 'Occlusal', 'Caries'),
          entry(16, 'Mesial', 'Restoration'),
          entry(16, 'Distal', 'Healthy'),
        ],
      })
    ).nativeElement as HTMLElement;
    const faceClass = (surface: ToothSurface) =>
      tooth(element, 16).querySelector(`[data-surface="${surface}"]`)!.getAttribute('class');

    expect(faceClass('Occlusal')).toBe('face attention');
    expect(faceClass('Mesial')).toBe('face treated');
    expect(faceClass('Distal')).toBe('face healthy');
    expect(faceClass('Vestibular')).toBe('face unrecorded');
    const symbols = Array.from(tooth(element, 16).querySelectorAll('text'), (t) =>
      t.textContent?.trim(),
    );
    expect(symbols.sort()).toEqual(['C', 'R', '✓']);
    expect(tooth(element, 17).querySelectorAll('text')).toHaveLength(0);
  });

  it.each(['Missing', 'Crown', 'ExtractionIndicated'] as const)(
    'draws the whole-tooth mark %s',
    async (condition) => {
      const element = (await render({ current: [entry(11, null, condition)] }))
        .nativeElement as HTMLElement;

      expect(tooth(element, 11).querySelector(`[data-whole="${condition}"]`)).not.toBeNull();
      expect(element.querySelectorAll('[data-whole]')).toHaveLength(1);
    },
  );

  it('marks a present tooth next to its number', async () => {
    const element = (await render({ current: [entry(11, null, 'Present')] }))
      .nativeElement as HTMLElement;

    expect(tooth(element, 11).querySelector('.number')?.textContent).toContain('✓');
    expect(tooth(element, 12).querySelector('.number')?.textContent).not.toContain('✓');
  });

  it('describes each tooth in words and tells which one is selected', async () => {
    const element = (await render({ current: [entry(16, 'Occlusal', 'Caries')], selected: 16 }))
      .nativeElement as HTMLElement;

    expect(tooth(element, 16).getAttribute('aria-label')).toBe('Pieza 16: oclusal con caries');
    expect(tooth(element, 16).getAttribute('aria-pressed')).toBe('true');
    expect(tooth(element, 17).getAttribute('aria-pressed')).toBe('false');
  });

  it('emits the tooth that was clicked', async () => {
    const fixture = await render();
    const clicked: number[] = [];
    fixture.componentInstance.toothClick.subscribe((number) => clicked.push(number));

    tooth(fixture.nativeElement as HTMLElement, 36).click();

    expect(clicked).toEqual([36]);
  });
});
