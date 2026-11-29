/** Game failures the client can show. The HTTP layer maps `code` to a status. */
export class GameError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "GameError";
    this.code = code;
  }
}

export function statusFor(code: string): number {
  switch (code) {
    case "unauthenticated":
      return 401;
    case "permission-denied":
      return 403;
    case "not-found":
      return 404;
    case "already-exists":
      return 409;
    case "resource-exhausted":
      return 429;
    case "invalid-argument":
    case "failed-precondition":
      return 400;
    default:
      return 500;
  }
}
