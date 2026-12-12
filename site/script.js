// Yoken landing page: copy buttons, tabs, live version/stars, and the replayed terminal session.
// Plain JS, no dependencies.

/* ---------- copy to clipboard ---------- */
const toast = document.getElementById("toast");
let toastTimer;
function say(msg) {
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 1800);
}

/** Clipboard API first; the old execCommand route for http:// pages and older browsers. */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch {}
    ta.remove();
    return ok;
  }
}

/** Last resort: select the text so the user can press ctrl/cmd+c. */
function selectText(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

// A button copies its data-copy-from element, or the visible command inside its [data-copy-scope].
document.querySelectorAll(".copy").forEach((btn) => {
  const label = btn.querySelector(".copy-label");
  const source = () =>
    btn.dataset.copyFrom
      ? document.getElementById(btn.dataset.copyFrom)
      : btn.closest("[data-copy-scope]").querySelector(".install-cmd:not([hidden])");
  btn.addEventListener("click", async () => {
    const el = source();
    if (await copyText(el.textContent.trim())) {
      btn.classList.add("copied");
      label.textContent = "copied";
      say("Copied. Paste it into your terminal.");
      setTimeout(() => {
        btn.classList.remove("copied");
        label.textContent = "copy";
      }, 2000);
    } else {
      selectText(el);
      say("Press Ctrl+C (⌘C on Mac) to copy.");
    }
  });
});

/* ---------- tabs (install method, model providers) ---------- */
document.querySelectorAll('[role="tablist"]').forEach((list) => {
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const select = (tab) =>
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    });
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const next = tabs[(i + step + tabs.length) % tabs.length];
      select(next);
      next.focus();
    });
  });
});

/* ---------- live version and stars from GitHub (the page works fine without them) ---------- */
const REPO = "https://api.github.com/repos/engineeredbyangelo/yoken";
const getJSON = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
getJSON(`${REPO}/releases/latest`)
  .then(({ tag_name }) => {
    if (/^v\d+\.\d+\.\d+$/.test(tag_name)) document.querySelectorAll("[data-version]").forEach((el) => (el.textContent = tag_name));
  })
  .catch(() => {});
getJSON(REPO)
  .then(({ stargazers_count: n }) => {
    if (typeof n !== "number" || n < 1) return;
    const el = document.querySelector("[data-stars]");
    el.textContent = `★ ${n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : n}`;
    el.hidden = false;
  })
  .catch(() => {});

/* ---------- the terminal replay ---------- */
// A scripted session that mirrors what Yoken really shows (same glyphs and messages).
const term = document.getElementById("term");
const tokens = document.getElementById("term-tokens");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let run = 0; // bumps on replay, so an old run stops writing
const sleep = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));

function line(html = "", cls = "") {
  const el = document.createElement("div");
  el.className = `ln ${cls}`;
  el.innerHTML = html;
  term.appendChild(el);
  // Keep the DOM small: the view only shows the newest lines anyway.
  while (term.children.length > 60) term.firstChild.remove();
  return el;
}

async function typeText(el, prefix, text, id, ms = 38) {
  el.classList.add("cursor");
  for (let i = 1; i <= text.length; i++) {
    if (id !== run) return;
    el.innerHTML = prefix + esc(text.slice(0, i));
    await sleep(ms);
  }
  el.classList.remove("cursor");
}

async function streamWords(el, prefix, text, id, ms = 45, cls = "") {
  let out = "";
  for (const word of text.split(/(?<= )/)) {
    if (id !== run) return;
    out += word;
    el.innerHTML = prefix + `<span class="${cls}">${esc(out)}</span>`;
    await sleep(ms);
  }
}

function setTokens(i, o) {
  tokens.textContent = `${i.toLocaleString()} in / ${o.toLocaleString()} out`;
}

const DIFF = [
  ["t-dim", "    def greet(name):"],
  ["t-del", "  -     print(f\"Helo, {name}!\")"],
  ["t-add", "  +     print(f\"Hello, {name}!\")"],
];

async function play() {
  const id = ++run;
  term.innerHTML = "";
  setTokens(0, 0);
  const live = () => id === run;

  // 1. the user asks
  const ask = line("", "t-user");
  await sleep(500);
  await typeText(ask, "› ", "Fix the typo in greet.py", id);
  if (!live()) return;
  line();
  await sleep(300);

  // 2. the model thinks, live, then it folds into one line
  const head = line('<span class="t-muted">✻ thinking</span>');
  const thought = line("");
  await streamWords(
    thought,
    "  ",
    "The user says there's a typo in greet.py. I should read the file first instead of guessing, then make the smallest possible edit.",
    id,
    55,
    "t-dim",
  );
  if (!live()) return;
  await sleep(300);
  thought.remove();
  head.innerHTML = '<span class="t-muted">✻ Thought for 2s · 26 words · <b>ctrl+t</b> to read</span>';
  setTokens(1214, 61);
  await sleep(500);

  // 3. a safe tool runs without asking
  line();
  line('<span class="t-tool">● <b>read</b></span><span class="t-muted">  greet.py</span>');
  await sleep(350);
  line('<span class="t-muted">  └ def greet(name):</span>');
  line('<span class="t-muted">        print(f"Helo, {name}!")</span>');
  await sleep(600);

  // 4. the model answers and asks to edit
  line();
  const a1 = line("");
  await streamWords(a1, '<span class="t-asst">◆ </span>', 'Found it: "Helo" should be "Hello". I\'ll fix it.', id, 60);
  if (!live()) return;
  setTokens(2480, 142);
  await sleep(300);
  line();
  line('<span class="t-tool">● <b>edit</b></span><span class="t-muted">  greet.py</span>');
  await sleep(300);

  // 5. the approval prompt, with the exact diff
  const box = line(
    `<div class="t-box"><div class="t-title">Allow <span class="t-tool">edit</span>?</div>` +
      `<div class="t-dim">edit → greet.py <span style="color:var(--magenta)">(edits file: +1 -1 lines)</span></div>` +
      DIFF.map(([c, t]) => `<div class="${c}">${esc(t)}</div>`).join("") +
      `<div style="margin-top:6px"><span class="t-ok t-key" id="key-y">y</span> allow   <span class="t-del t-key">n</span> deny   ` +
      `<span class="t-asst t-key">a</span> always allow edit   <span class="t-muted">esc deny</span></div></div>`,
  );
  await sleep(2200);
  if (!live()) return;
  const y = box.querySelector("#key-y");
  if (y) y.style.cssText = "background:var(--green);color:#07080d;border-radius:4px;padding:0 4px";
  await sleep(500);
  box.remove();

  // 6. the change stays in the transcript as a diff
  line('<span class="t-dim">  edit → greet.py </span><span style="color:var(--magenta)">(edits file: +1 -1 lines)</span>');
  DIFF.forEach(([c, t]) => line(esc(t), c));
  line('<span class="t-muted">  └ Edited greet.py</span>');
  await sleep(500);

  // 7. the final answer
  line();
  const a2 = line("");
  await streamWords(
    a2,
    '<span class="t-asst">◆ </span>',
    'Fixed. greet("Ada") now prints "Hello, Ada!". One line changed, nothing else touched.',
    id,
    55,
  );
  if (!live()) return;
  setTokens(3907, 219);
  line();
  const prompt = line('<span class="t-user">› </span>');
  prompt.classList.add("cursor");

  // Loop, unless the visitor prefers less motion.
  if (!reduceMotion) {
    await new Promise((r) => setTimeout(r, 7000));
    if (live()) play();
  }
}

document.querySelector(".replay").addEventListener("click", play);

// Start when the terminal scrolls into view (it is just under the hero).
const observer = new IntersectionObserver(
  (entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      observer.disconnect();
      play();
    }
  },
  { threshold: 0.25 },
);
observer.observe(term);
