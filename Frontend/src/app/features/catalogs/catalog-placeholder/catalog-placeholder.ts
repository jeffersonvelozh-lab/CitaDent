import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/** Stands in for a catalog tab that is not built yet (1c-05b and 1c-05c). */
@Component({
  selector: 'app-catalog-placeholder',
  template: `<p class="placeholder">Próximamente: {{ what }}.</p>`,
  styles: `
    .placeholder {
      color: var(--color-text-muted);
    }
  `,
})
export class CatalogPlaceholder {
  protected readonly what = (inject(ActivatedRoute).snapshot.data['what'] as string) ?? '';
}
