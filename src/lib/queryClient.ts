import { resolveApiUrl } from "./apiClient";
import { getAuthToken } from "./auth";

export async function apiRequest(method: string, url: string, data?: any) {
  const yaotuToken = getAuthToken();
  const fullUrl = resolveApiUrl(url);

  const config: RequestInit = {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(yaotuToken && { Authorization: `Bearer ${yaotuToken}` }),
    },
  };

  if (data && method !== "GET") {
    config.body = JSON.stringify(data);
  }

  const response = await fetch(fullUrl, config);

  if (!response.ok) {
    // The server's `code` (for example SUPPLEMENTAL_REQUEST_CHANGED) travels with the error so a
    // caller can tell a known refusal from a failure.
    const body = await response.json().catch(() => null);
    throw Object.assign(new Error(`API request failed: ${response.status} ${response.statusText}`), {
      status: response.status,
      code: typeof body?.code === "string" ? body.code : undefined,
    });
  }

  return response.json();
}
