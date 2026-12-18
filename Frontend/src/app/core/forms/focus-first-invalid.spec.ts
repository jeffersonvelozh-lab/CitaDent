import { Component, ElementRef, inject, Injector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { focusFirstInvalid } from './focus-first-invalid';

@Component({
  template: `
    <input id="name" [attr.aria-invalid]="nameInvalid()" />
    <input id="phone" [attr.aria-invalid]="phoneInvalid()" />
    <div [class.mat-form-field-invalid]="emailInvalid()"><input id="email" required /></div>
  `,
})
class Host {
  readonly nameInvalid = signal('false');
  readonly phoneInvalid = signal('false');
  readonly emailInvalid = signal(false);
  readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly injector = inject(Injector);
}

describe('focusFirstInvalid', () => {
  const render = async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return fixture;
  };

  it('focuses the first field marked invalid, once the errors are rendered', async () => {
    const fixture = await render();
    const page = fixture.componentInstance;

    // As after markAllAsTouched(): the field shows its error only in the next render.
    page.phoneInvalid.set('true');
    focusFirstInvalid(page.host, page.injector);
    await fixture.whenStable();

    expect(document.activeElement?.id).toBe('phone');
  });

  it('picks the first one in the page order', async () => {
    const fixture = await render();
    const page = fixture.componentInstance;

    page.nameInvalid.set('true');
    page.phoneInvalid.set('true');
    focusFirstInvalid(page.host, page.injector);
    await fixture.whenStable();

    expect(document.activeElement?.id).toBe('name');
  });

  it('finds an empty required field, which Material shows as invalid without aria-invalid', async () => {
    const fixture = await render();
    const page = fixture.componentInstance;

    page.emailInvalid.set(true);
    focusFirstInvalid(page.host, page.injector);
    await fixture.whenStable();

    expect(document.activeElement?.id).toBe('email');
  });

  it('leaves the focus alone when no field shows an error', async () => {
    const fixture = await render();
    const page = fixture.componentInstance;

    focusFirstInvalid(page.host, page.injector);
    await fixture.whenStable();

    expect(document.activeElement).toBe(document.body);
  });
});
