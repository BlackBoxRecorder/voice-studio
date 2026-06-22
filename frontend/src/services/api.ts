/** 统一 fetch 封装 */

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public detail?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiGet<T>(url: string): Promise<T> {
  const resp = await fetch(url);
  if (!resp.ok) {
    const errData = await resp.json().catch(() => ({}));
    throw new ApiError(
      errData.detail || `请求失败 (HTTP ${resp.status})`,
      resp.status,
      errData.detail,
    );
  }
  return resp.json();
}

export async function apiPost<T>(
  url: string,
  body: unknown,
  options?: { headers?: Record<string, string> },
): Promise<T> {
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const errData = await resp.json().catch(() => ({}));
    throw new ApiError(
      errData.detail || `请求失败 (HTTP ${resp.status})`,
      resp.status,
      errData.detail,
    );
  }
  return resp.json();
}

export async function apiPostForm<T>(
  url: string,
  formData: FormData,
): Promise<T> {
  const resp = await fetch(url, {
    method: "POST",
    body: formData,
  });
  if (!resp.ok) {
    const errData = await resp.json().catch(() => ({}));
    const errMsg = errData.detail || errData.error;
    throw new ApiError(
      errMsg || `请求失败 (HTTP ${resp.status})`,
      resp.status,
      errMsg,
    );
  }
  return resp.json();
}

export async function apiDelete<T>(url: string): Promise<T> {
  const resp = await fetch(url, { method: "DELETE" });
  if (!resp.ok) {
    const errData = await resp.json().catch(() => ({}));
    throw new ApiError(
      errData.detail || `请求失败 (HTTP ${resp.status})`,
      resp.status,
      errData.detail,
    );
  }
  return resp.json();
}
