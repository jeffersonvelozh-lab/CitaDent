// Helpers for unit tests only.
import { MATERIAL_ANIMATIONS } from '@angular/material/core';

/**
 * jsdom never finishes CSS animations, so dialogs and snack bars would never report that they
 * closed. Add to the test providers of any component that opens them.
 */
export function provideNoMaterialAnimations() {
  return [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }];
}
