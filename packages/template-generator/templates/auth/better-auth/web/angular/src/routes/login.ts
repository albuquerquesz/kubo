import { Component, signal } from "@angular/core";

import { SignInForm } from "@/components/sign-in-form";
import { SignUpForm } from "@/components/sign-up-form";

@Component({
  selector: "app-login",
  imports: [SignInForm, SignUpForm],
  template: `
    @if (showSignIn()) {
      <app-sign-in-form (switchForm)="showSignIn.set(false)" />
    } @else {
      <app-sign-up-form (switchForm)="showSignIn.set(true)" />
    }
  `,
})
export class Login {
  protected readonly showSignIn = signal(false);
}
