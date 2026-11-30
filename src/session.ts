import { appendFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Every event is appended as one JSON line. Plain files you own. */
export class SessionLog {
  readonly path: string;
  constructor() {
    const dir = join(homedir(), ".yoken", "sessions");
    mkdirSync(dir, { recursive: true });
    this.path = join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`);
  }
  write(type: string, data: unknown) {
    appendFileSync(this.path, JSON.stringify({ t: Date.now(), type, data }) + "\n");
  }
}
