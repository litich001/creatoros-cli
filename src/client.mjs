const DEFAULT_ORIGIN = "https://creatoros.com.cn";
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;

export class PublicError extends Error {
  constructor(code, message, exitCode = 1) {
    super(message);
    this.code = code;
    this.exitCode = exitCode;
  }
}

function resolveOrigin(value) {
  try {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol === "https:" || (url.protocol === "http:" && loopback))
        && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash) {
      return url.origin;
    }
  } catch {
    // Keep configuration values out of errors.
  }
  throw new PublicError("CONFIG", "Use an HTTPS origin or a loopback HTTP origin, with no path or credentials.", 2);
}

async function readJson(response) {
  if (!response.body) throw new PublicError("INVALID_RESPONSE", "Creator OS returned an empty response.");
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_RESPONSE_BYTES) {
        await reader.cancel().catch(() => {});
        throw new PublicError("INVALID_RESPONSE", "Creator OS returned a response larger than 5 MiB.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(new TextDecoder().decode(Buffer.concat(chunks, size)));
}

export async function request(endpoint, { origin, authenticated, timeoutMs = 10_000 }) {
  const base = resolveOrigin(origin ?? (process.env.CREATOROS_URL || DEFAULT_ORIGIN));
  const headers = { Accept: "application/json" };
  if (authenticated) {
    const apiKey = process.env.CREATOROS_API_KEY;
    const credential = apiKey || process.env.CREATOROS_TOKEN;
    if (!credential) throw new PublicError("AUTH_REQUIRED", "Set CREATOROS_API_KEY or CREATOROS_TOKEN in your environment.", 3);
    if (/[^\x21-\x7E]/.test(credential)) {
      throw new PublicError("CONFIG", "Creator OS credentials must contain only visible ASCII characters.", 2);
    }
    headers.Authorization = `Bearer ${credential}`;
    if (apiKey) headers["X-CreatorOS-Key"] = apiKey;
  }

  try {
    const response = await fetch(base + endpoint, {
      method: "GET",
      redirect: "error",
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 401 || response.status === 403) {
        throw new PublicError("AUTH_REQUIRED", "Creator OS did not accept the credential or grant access.", 3);
      }
      if (response.status === 404) throw new PublicError("NOT_FOUND", "The API endpoint or resource was not found.");
      throw new PublicError("HTTP_ERROR", `Creator OS returned HTTP ${response.status}.`);
    }
    if (!/^application\/(?:json|[\w.+-]+\+json)\b/i.test(response.headers.get("content-type") || "")) {
      await response.body?.cancel();
      throw new PublicError("INVALID_RESPONSE", "Creator OS returned a non-JSON response.");
    }
    const data = await readJson(response);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new PublicError("INVALID_RESPONSE", "Creator OS returned an unexpected JSON response.");
    }
    return data;
  } catch (error) {
    if (error instanceof PublicError) throw error;
    if (error.name === "SyntaxError") throw new PublicError("INVALID_RESPONSE", "Creator OS returned invalid JSON.");
    if (error.name === "TimeoutError") throw new PublicError("TIMEOUT", "The Creator OS request timed out.");
    throw new PublicError("NETWORK_ERROR", "The Creator OS request failed or attempted a redirect.");
  }
}
