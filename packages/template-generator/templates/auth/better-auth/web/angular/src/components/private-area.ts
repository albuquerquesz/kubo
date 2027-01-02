import { Component, computed, effect, inject, signal } from "@angular/core";
import { Router, RouterOutlet } from "@angular/router";

import { Session } from "@/lib/session";

/** Shows its child routes only while there is a session, and leaves for the login page when it ends. */
@Component({
  selector: "app-private-area",
  imports: [RouterOutlet],
  template: `
    @if (session.state().data) {
      <router-outlet />
    } @else if (isWaiting()) {
      <p role="status" class="py-10 text-center text-sm text-muted-foreground">Loading...</p>
    } @else if (session.state().error) {
      <section
        role="alert"
        class="mx-auto grid max-w-md justify-items-center gap-2 p-10 text-center"
      >
        <h1 class="text-xl font-semibold">Could not reach the server</h1>
        <p class="text-sm text-muted-foreground">Your session was not checked. Try again.</p>
        <button type="button" class="button button-outline mt-2" (click)="check()">
          Try again
        </button>
      </section>
    }
  `,
})
export class PrivateArea {
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly isChecking = signal(true);
  protected readonly isWaiting = computed(
    () => this.isChecking() || this.session.state().isPending,
  );

  constructor() {
    void this.check();
    effect(() => {
      const { data, error } = this.session.state();
      // Without an answer from the server, nobody knows whether the session ended.
      if (data || error || this.isWaiting() || this.router.currentNavigation()) return;
      void this.router.navigateByUrl("/login", { replaceUrl: true });
    });
  }

  protected async check() {
    this.isChecking.set(true);
    await this.session.refresh();
    this.isChecking.set(false);
  }
}
