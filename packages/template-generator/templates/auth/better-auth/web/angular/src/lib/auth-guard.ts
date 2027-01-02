import { inject } from "@angular/core";
import { type CanActivateFn, Router } from "@angular/router";

import { authClient } from "./auth-client";

export const authGuard: CanActivateFn = async () => {
  const router = inject(Router);
  const { data } = await authClient.getSession();
  return data ? true : router.createUrlTree(["/login"]);
};
