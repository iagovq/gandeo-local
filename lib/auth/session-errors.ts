export function isAuthSessionError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);

  return /auth session missing|authentication required|refresh token not found|invalid refresh token|jwt expired/i.test(
    message,
  );
}
