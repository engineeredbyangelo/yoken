import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { CancelledError, postStream } from "../src/providers/stream.js";

const original = globalThis.fetch;
afterEach(() => (globalThis.fetch = original));

/** A fetch that answers with headers, sends `first`, then goes silent (or never answers if `first` is null). */
function silentServer(first: string | null) {
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const signal = init.signal!;
    const aborted = () => Object.assign(new Error("aborted"), { name: "AbortError" });
    if (first === null) return new Promise((_, reject) => signal.addEventListener("abort", () => reject(aborted())));
    return new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode(first));
          signal.addEventListener("abort", () => c.error(aborted()));
        },
      }),
    );
  }) as typeof fetch;
}

async function drain(gen: AsyncGenerator<any>) {
  const out: any[] = [];
  for await (const e of gen) out.push(e);
  return out;
}

describe("postStream", () => {
  it("gives up when the server never answers", async () => {
    silentServer(null);
    await assert.rejects(drain(postStream("http://x", {}, {}, { name: "openai", idleMs: 30 })), /openai: no data from the server for 0s/);
  });

  it("gives up when the server goes silent mid-stream, after yielding what it sent", async () => {
    silentServer('data: {"n":1}\n\n');
    const seen: any[] = [];
    const gen = postStream("http://x", {}, {}, { name: "openai", idleMs: 30 });
    await assert.rejects(async () => {
      for await (const e of gen) seen.push(e);
    }, /no data from the server/);
    assert.deepEqual(seen, [{ n: 1 }]);
  });

  it("throws CancelledError when the user aborts", async () => {
    silentServer('data: {"n":1}\n\n');
    const controller = new AbortController();
    const gen = postStream("http://x", {}, {}, { name: "openai", signal: controller.signal, idleMs: 5_000 });
    await gen.next();
    controller.abort();
    await assert.rejects(gen.next(), CancelledError);
  });

  it("closes the connection when the caller stops reading early", async () => {
    let signal: AbortSignal | undefined;
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      signal = init.signal!;
      return new Response('data: {"n":1}\n\ndata: {"n":2}\n\n');
    }) as typeof fetch;
    for await (const _ of postStream("http://x", {}, {}, { name: "t" })) break;
    assert.equal(signal?.aborted, true);
  });

  it("does not even send the request when already cancelled", async () => {
    let called = false;
    globalThis.fetch = (async () => ((called = true), new Response(""))) as typeof fetch;
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(drain(postStream("http://x", {}, {}, { name: "openai", signal: controller.signal })), CancelledError);
    assert.equal(called, false);
  });
});
