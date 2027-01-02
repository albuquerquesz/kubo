import { DestroyRef, Injectable, inject, signal } from "@angular/core";

import { authClient } from "./auth-client";

/** Better Auth has no Angular client, so this exposes its session store as a signal. */
@Injectable({ providedIn: "root" })
export class Session {
  private readonly value = signal(authClient.useSession.get());
  readonly state = this.value.asReadonly();

  constructor() {
    const unsubscribe = authClient.useSession.subscribe((next) => this.value.set(next));
    inject(DestroyRef).onDestroy(unsubscribe);
  }

  /** Asks the server for the session and waits for the answer. */
  async refresh() {
    await this.state().refetch();
    // Better Auth drops a request when a newer one starts, so the answer may still be on its way.
    if (!this.state().isRefetching) return;
    await new Promise<void>((resolve) => {
      const stop = authClient.useSession.listen((next) => {
        if (next.isRefetching) return;
        stop();
        resolve();
      });
    });
  }
}
