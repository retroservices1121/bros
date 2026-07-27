export type AuthErrorCode =
  | "NONCE_NOT_FOUND"
  | "NONCE_EXPIRED"
  | "NONCE_CONSUMED"
  | "INVALID_SIGNATURE"
  | "SESSION_INVALID"
  | "LINK_TOKEN_NOT_FOUND"
  | "LINK_TOKEN_EXPIRED"
  | "LINK_TOKEN_CONSUMED"
  | "IDENTITY_ALREADY_LINKED";

export class AuthError extends Error {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

export function isAuthError(err: unknown): err is AuthError {
  return err instanceof AuthError;
}
