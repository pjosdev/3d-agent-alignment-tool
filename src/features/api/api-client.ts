export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type RequestOptions = { method?: string; json?: unknown; form?: FormData };

export async function apiRequest<Result>(path: string, options: RequestOptions = {}) {
  let body: BodyInit | undefined;
  const headers: Record<string, string> = {};
  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  }
  if (options.form) {
    body = options.form;
  }
  let method = options.method;
  if (!method) {
    method = body === undefined ? "GET" : "POST";
  }

  const response = await fetch(path, { method, headers, body });
  const responseBody = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) {
    throw new ApiError(response.status, responseBody?.error ?? "Something went wrong.");
  }
  return responseBody as Result;
}
