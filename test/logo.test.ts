import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { LOGO } from "../src/ui/logo.js";

describe("logo", () => {
  it("install.sh prints the same wordmark as the app", () => {
    const script = readFileSync(new URL("../install.sh", import.meta.url), "utf8");
    const art = script.split("<<'ART'\n")[1]?.split("\nART")[0];
    assert.ok(art, "install.sh should contain the <<'ART' heredoc");
    assert.deepEqual(art.split("\n"), LOGO);
  });
});
