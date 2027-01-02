type AuthResponse = { error: { message?: string; statusText: string } | null };

/**
 * Waits for a Better Auth request and returns what to tell the person, or null when it worked.
 * With the server down the request rejects instead of returning an error.
 */
export async function getAuthError(request: Promise<AuthResponse>) {
  try {
    const { error } = await request;
    return error && (error.message || error.statusText || "Something went wrong. Try again.");
  } catch {
    return "Could not reach the server. Try again.";
  }
}
