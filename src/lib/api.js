// Thin client for the FastAPI backend, reached directly through the ngrok address.
import { BACKEND_URL } from "../config";

export const API_BASE = BACKEND_URL.replace(/\/$/, "");

export class ServiceError extends Error {
  constructor(message, { offline = false, status = 0 } = {}) {
    super(message);
    this.offline = offline;
    this.status = status;
  }
}

// ngrok's free tier shows a warning page to browsers; this header skips it for the app.
const HEADERS = { "ngrok-skip-browser-warning": "true" };

async function request(path, { method = "GET", body, timeoutMs = 10000, signal } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("timeout"), timeoutMs);
  signal?.addEventListener("abort", () => controller.abort("cancelled"), { once: true });
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: body ? { ...HEADERS, "Content-Type": "application/json" } : HEADERS,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch {
    const reason = controller.signal.reason;
    if (reason === "timeout") {
      throw new ServiceError("The scene service took too long to answer. Try again in a moment.");
    }
    if (reason === "cancelled") throw new ServiceError("Cancelled.");
    throw new ServiceError(
      "I cannot reach the SceneVoice service. Make sure the backend is running.",
      { offline: true }
    );
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    let detail = null;
    try {
      const data = await response.json();
      if (typeof data.detail === "string") detail = data.detail;
    } catch {
      // not a FastAPI error body
    }
    if (!detail && response.status >= 500) {
      throw new ServiceError(
        "I cannot reach the SceneVoice service. Make sure the backend is running.",
        { offline: true, status: response.status }
      );
    }
    throw new ServiceError(detail || `The scene service returned an error (${response.status}).`, { status: response.status });
  }
  return response.json();
}

export function analyze({ image, tasks, signal, timeoutMs = 90000 }) {
  return request("/analyze", { method: "POST", body: { image, tasks }, timeoutMs, signal });
}

export function fetchHealth() {
  return request("/health", { timeoutMs: 4000 });
}

export function sendFeedback(scanId, helpful) {
  return request("/feedback", { method: "POST", body: { scan_id: scanId, helpful }, timeoutMs: 5000 });
}

export function fetchStats() {
  return request("/stats", { timeoutMs: 5000 });
}
