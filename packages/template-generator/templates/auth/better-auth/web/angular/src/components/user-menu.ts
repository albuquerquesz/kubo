import { Component, inject, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";

import { authClient } from "@/lib/auth-client";
import { getAuthError } from "@/lib/auth-error";
import { Session } from "@/lib/session";

@Component({
  selector: "app-user-menu",
  imports: [RouterLink],
  template: `
    @if (session.state().isPending) {
      <div class="h-9 w-24 animate-pulse rounded-lg bg-muted"></div>
    } @else if (session.state().data; as data) {
      <button type="button" class="button button-outline max-w-40" popovertarget="user-menu">
        <span class="truncate">{{ data.user.name }}</span>
      </button>
      <div
        id="user-menu"
        popover
        class="card fixed inset-auto top-13 right-4 w-56 p-1 text-sm text-foreground shadow-lg"
      >
        <p class="truncate px-3 py-2 text-muted-foreground">{{ data.user.email }}</p>
        <button
          type="button"
          class="w-full rounded-lg px-3 py-2 text-left text-destructive hover:bg-muted"
          (click)="signOut()"
        >
          Sign Out
        </button>
        @if (error(); as message) {
          <p role="alert" class="px-3 py-2 text-destructive">{{ message }}</p>
        }
      </div>
    } @else {
      <a routerLink="/login" class="button button-outline">Sign In</a>
    }
  `,
})
export class UserMenu {
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly error = signal<string | null>(null);

  protected async signOut() {
    this.error.set(null);
    this.error.set(await getAuthError(authClient.signOut()));
    if (this.error()) return;
    await this.router.navigateByUrl("/");
  }
}
