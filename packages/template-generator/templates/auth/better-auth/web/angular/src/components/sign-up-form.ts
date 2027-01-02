import { Component, inject, output, signal } from "@angular/core";
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { Router } from "@angular/router";

import { authClient } from "@/lib/auth-client";
import { getAuthError } from "@/lib/auth-error";

@Component({
  selector: "app-sign-up-form",
  imports: [ReactiveFormsModule],
  template: `
    <section class="mx-auto mt-10 w-full max-w-md p-6">
      <h1 class="mb-6 text-center text-3xl font-bold">Create Account</h1>
      <form [formGroup]="form" (ngSubmit)="submit()" class="grid gap-4">
        <div class="grid gap-2">
          <label for="name" class="text-sm font-medium">Name</label>
          <input
            id="name"
            type="text"
            autocomplete="name"
            formControlName="name"
            class="input"
            [attr.aria-invalid]="isInvalid('name')"
            [attr.aria-describedby]="isInvalid('name') ? 'name-error' : null"
          />
          @if (isInvalid("name")) {
            <p id="name-error" class="text-sm text-destructive">
              Name must be at least 2 characters
            </p>
          }
        </div>
        <div class="grid gap-2">
          <label for="email" class="text-sm font-medium">Email</label>
          <input
            id="email"
            type="email"
            autocomplete="email"
            formControlName="email"
            class="input"
            [attr.aria-invalid]="isInvalid('email')"
            [attr.aria-describedby]="isInvalid('email') ? 'email-error' : null"
          />
          @if (isInvalid("email")) {
            <p id="email-error" class="text-sm text-destructive">Invalid email address</p>
          }
        </div>
        <div class="grid gap-2">
          <label for="password" class="text-sm font-medium">Password</label>
          <input
            id="password"
            type="password"
            autocomplete="new-password"
            formControlName="password"
            class="input"
            [attr.aria-invalid]="isInvalid('password')"
            [attr.aria-describedby]="isInvalid('password') ? 'password-error' : null"
          />
          @if (isInvalid("password")) {
            <p id="password-error" class="text-sm text-destructive">
              Password must be at least 8 characters
            </p>
          }
        </div>
        @if (error(); as message) {
          <p role="alert" class="text-sm text-destructive">{{ message }}</p>
        }
        <button type="submit" class="button button-primary" [disabled]="pending()">
          {{ pending() ? "Submitting..." : "Sign Up" }}
        </button>
      </form>
      <button type="button" class="button button-ghost mt-4 w-full" (click)="switchForm.emit()">
        Already have an account? Sign In
      </button>
    </section>
  `,
})
export class SignUpForm {
  readonly switchForm = output();

  private readonly router = inject(Router);
  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ["", [Validators.required, Validators.minLength(2)]],
    email: ["", [Validators.required, Validators.email]],
    password: ["", [Validators.required, Validators.minLength(8)]],
  });

  protected isInvalid(name: keyof typeof this.form.controls) {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  protected async submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    this.pending.set(true);
    this.error.set(null);
    this.error.set(await getAuthError(authClient.signUp.email(this.form.getRawValue())));
    this.pending.set(false);

    if (this.error()) return;
    await this.router.navigateByUrl("/dashboard");
  }
}
