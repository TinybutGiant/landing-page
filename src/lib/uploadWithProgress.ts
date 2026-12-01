import { resolveApiUrl } from "./apiClient";
import { getAuthToken } from "./auth";

// fetch reports no upload progress, so a file upload that shows a progress bar goes through
// XMLHttpRequest. It resolves with the JSON body on success and throws an Error with the server's
// message otherwise, as authApi.upload does.
export function uploadWithProgress(
  path: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<any> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", resolveApiUrl(path));
    const token = getAuthToken();
    if (token) request.setRequestHeader("Authorization", `Bearer ${token}`);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      let body: any = null;
      try {
        body = JSON.parse(request.responseText);
      } catch {
        // A non-JSON body (a proxy error page) carries no message to show.
      }
      if (request.status >= 200 && request.status < 300) resolve(body);
      else reject(new Error(body?.error || body?.message || `Upload failed: ${request.status}`));
    };
    request.onerror = () => reject(new Error("Upload failed: network error"));
    const formData = new FormData();
    formData.append("file", file);
    request.send(formData);
  });
}
