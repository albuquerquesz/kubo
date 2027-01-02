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
}
