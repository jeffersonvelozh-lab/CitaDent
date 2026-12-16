import { Component } from '@angular/core';

@Component({
  selector: 'app-login-page',
  template: `
    <main class="login">
      <h1>CitaDent</h1>
      <p>Próximamente: el inicio de sesión.</p>
    </main>
  `,
  styles: `
    .login {
      max-width: 24rem;
      margin: 10vh auto;
      padding: var(--space-6);
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius);
      text-align: center;
    }
  `,
})
export class LoginPage {}
