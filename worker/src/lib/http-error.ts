export interface HttpErrorOptions {
  code?: string | number;
  details?: string;
}

/** Error that maps cleanly to an HTTP response. */
export class HttpError extends Error {
  public readonly code?: string | number;
  public readonly details?: string;

  constructor(
    public readonly status: number,
    message: string,
    options?: HttpErrorOptions
  ) {
    super(message);
    this.name = 'HttpError';
    this.code = options?.code;
    this.details = options?.details;
  }
}
