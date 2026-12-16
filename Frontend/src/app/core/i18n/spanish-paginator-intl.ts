import { Injectable } from '@angular/core';
import { MatPaginatorIntl } from '@angular/material/paginator';

/** Spanish texts for every `mat-paginator`. */
@Injectable()
export class SpanishPaginatorIntl extends MatPaginatorIntl {
  override itemsPerPageLabel = 'Por página:';
  override nextPageLabel = 'Página siguiente';
  override previousPageLabel = 'Página anterior';
  override firstPageLabel = 'Primera página';
  override lastPageLabel = 'Última página';

  override getRangeLabel = (page: number, pageSize: number, length: number): string => {
    const pages = Math.max(1, Math.ceil(length / pageSize));
    return `Página ${Math.min(page + 1, pages)} de ${pages}`;
  };
}

/**
 * Add to the `providers` of a lazy page that uses `mat-paginator`. Registering it in app.config
 * would pull the paginator into the initial bundle.
 */
export function provideSpanishPaginator() {
  return [{ provide: MatPaginatorIntl, useClass: SpanishPaginatorIntl }];
}
