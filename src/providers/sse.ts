/**
 * Minimal Server-Sent Events parser. Both Anthropic and OpenAI stream
 * responses as lines of `data: {json}` separated by blank lines.
 * Yields each parsed JSON payload. Small on purpose so you can read it.
 * `onChunk` is called whenever bytes arrive (used for the idle timeout).
 */
export async function* sse(res: Response, onChunk?: () => void): AsyncGenerator<any> {
  if (!res.body) throw new Error("Response has no body to stream");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    onChunk?.();
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) !== -1) {
      const event = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      for (const line of event.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        yield JSON.parse(data);
      }
    }
  }
}
