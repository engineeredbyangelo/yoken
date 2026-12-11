import { sse } from "./sse.js";

/** Give up when the server sends nothing at all for this long. Any chunk resets the clock. */
export const IDLE_TIMEOUT_MS = 120_000;

/** Thrown when the user cancels (Esc). The UI shows it as a notice, not an error. */
export class CancelledError extends Error {
  constructor() {
    super("Cancelled.");
    this.name = "CancelledError";
  }
}

interface StreamOptions {
  /** Provider name, used in error messages ("openai 401: …"). */
  name: string;
  /** Aborted by the user to cancel the request. */
  signal?: AbortSignal;
  idleMs?: number;
}

/**
 * POSTs a JSON body and yields the server-sent events of the reply.
 * Shared by every provider so they all fail the same, visible way:
 * HTTP errors, a silent server (idle timeout) and user cancels each become a clear error.
 */
export async function* postStream(url: string, headers: Record<string, string>, body: unknown, opts: StreamOptions): AsyncGenerator<any> {
  const { name, signal, idleMs = IDLE_TIMEOUT_MS } = opts;
  if (signal?.aborted) throw new CancelledError();

  const ctrl = new AbortController();
  const cancel = () => ctrl.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  let timedOut = false;
  let timer: NodeJS.Timeout | undefined;
  const resetIdle = () => {
    clearTimeout(timer);
    timer = setTimeout(() => ((timedOut = true), ctrl.abort()), idleMs);
  };

  try {
    resetIdle();
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`${name} ${res.status}: ${await res.text()}`);
    yield* sse(res, resetIdle);
  } catch (e) {
    if (signal?.aborted) throw new CancelledError();
    if (timedOut) throw new Error(`${name}: no data from the server for ${Math.round(idleMs / 1000)}s, gave up. Try again.`);
    throw e;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
    // Closes the connection if the caller stopped reading early (e.g. on an in-stream error).
    ctrl.abort();
  }
}
