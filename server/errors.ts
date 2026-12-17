/** An error the person or agent can act on. The API returns it as JSON, MCP as a tool error. */
export class AppError extends Error {
  readonly status: 400 | 404 | 409;

  constructor(status: 400 | 404 | 409, message: string) {
    super(message);
    this.status = status;
  }
}

export function changedSinceYouLooked() {
  return new AppError(409, "This changed since you looked. Read it again before deciding.");
}

export function notFound(what: string) {
  return new AppError(404, `${what} not found.`);
}
