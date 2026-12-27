// Khối đặc biệt trong bài học: code chạy được, kết quả, hình từng bước, bản đồ khái niệm. Kèm cách hiện kết quả chạy
import { esc, mdInline, cpp, onFence } from "./util.js";
import { t, lang, explain } from "./i18n.js";
import { $, $$, get } from "./core.js";
import { icon } from "./icons.js";
import { editor } from "./editor.js";
import * as J from "./judge/judge.js";

const blocks = [], live = {};      // code gốc của từng khối, và ô sửa code đang mở
export const clear = () => { blocks.length = 0; Object.keys(live).forEach(k => delete live[k]); };

const tool = (act, n, ic, label, bare) => `<button data-act="${act}" data-n="${n}" ${bare ? `class="bare" aria-label="${label}" title="${label}"` : ""}>${icon(ic, 17)}${bare ? "" : `<span>${label}</span>`}</button>`;
export function codeBox(code, { bad, good, run, asm, asan, ask } = {}) {
  const n = blocks.push({ code, asan }) - 1;
  return `<div class="code ${bad ? "bad" : good ? "good" : ""}" id="b${n}"><div class="tools"><b class="tag">${bad ? t("wrongCode") : good ? t("goodCode") : "C++"}</b>
    ${run ? tool("run", n, "play", t("run")) + tool("edit", n, "edit", t("edit")) : ""}${asm ? tool("asm", n, "chip", t("asm")) : ""}${tool("copy", n, "copy", t("copy"), true)}${ask ? `<button data-ask="code" class="bare" aria-label="${t("askAi")}" title="${t("askAi")}">${icon("chat", 17)}</button>` : ""}</div>
    <div class="src"><pre tabindex="0"><code>${cpp(code)}</code></pre></div>${run || asm ? `<div class="live" role="status"></div>` : ""}</div>`;
}
onFence((info, body) => {
  const f = info.split(/\s+/), k = f[0], has = x => f.includes(x);
  if (k === "diagram") return `<figure class="dia" data-src="${esc(f[1])}" data-caps="${esc(body)}"></figure>`;
  if (k === "output") return `<div class="out"><span>${t("expected")}</span><pre>${esc(body)}</pre></div>`;
  if (k === "map") return `<ol class="cmap">${body.split("\n").filter(Boolean).map((l, i) => { const [a, b] = l.split(" :: "); return `<li><button data-act="jump" data-to="s${i + 1}"><span class="no">${i + 1}</span><b>${mdInline(a)}</b><span>${mdInline(b)}</span></button></li>`; }).join("")}</ol>`;
  if (k !== "cpp") return null;
  return codeBox(body, { bad: has("bad"), good: has("good"), run: has("run"), asm: has("asm"), asan: has("asan"), ask: has("run") || has("asm") });
});

/* ── Hình SVG, bấm để xem từng bước ── */
export async function diagrams(root) {
  await Promise.all($$(".dia", root).map(async f => {
    const svg = new DOMParser().parseFromString(await get(`diagrams/${f.dataset.src}.svg`), "image/svg+xml").documentElement;
    if (lang() === "en") svg.querySelectorAll("[data-en]").forEach(e => e.textContent = e.dataset.en);
    const caps = f.dataset.caps.split("\n").filter(Boolean).map(c => c.replace(/^\d+\.\s*/, "")), steps = caps.length;
    svg.setAttribute("role", "img"); svg.setAttribute("aria-label", caps.join(" "));
    f.innerHTML = `<div class="pic"></div><figcaption><p aria-live="polite"></p>${steps > 1 ? `<div class="steps"><button data-d="-1">${icon("left", 17)}${t("prev")}</button><span></span><button data-d="1" class="go">${t("next")}${icon("right", 17)}</button></div>` : ""}</figcaption>`;
    $(".pic", f).append(document.importNode(svg, true));
    let s = 1;
    const show = () => {
      $$("[data-from],[data-to]", f).forEach(e => e.classList.toggle("off", s < +(e.dataset.from || 1) || s > +(e.dataset.to || 99)));
      $("figcaption p", f).innerHTML = mdInline(caps[s - 1]);
      if (steps > 1) { $(".steps span", f).textContent = `${t("step")} ${s}/${steps}`; $("[data-d='-1']", f).disabled = s === 1; $("[data-d='1']", f).disabled = s === steps; }
    };
    f.addEventListener("click", e => { const d = +e.target.closest("[data-d]")?.dataset.d; if (d) { s = Math.min(steps, Math.max(1, s + d)); show(); } });
    show();
  }));
}

/* ── Hiện kết quả chạy ── */
const lineBtn = n => `<button class="ln" data-act="goto" data-line="${n}">${t("line")} ${n}</button>`;
export const errorsHtml = r => `<div class="fail-box"><b>${t("compileErr")}</b>${r.errors.length ? `<ul class="errs">${r.errors.slice(0, 6).map(e => `<li>${e.line && e.file !== "tests" ? lineBtn(e.line) : ""}<code>${esc(e.msg)}</code>${explain(e.msg) ? `<p>${esc(explain(e.msg))}</p>` : ""}</li>`).join("")}</ul>` : `<pre>${esc((r.log || "").slice(0, 1500))}</pre>`}</div>`;
export const warnHtml = r => { const w = (r.warnings || []).filter(w => w.file === "solution.cpp"); return w.length ? `<details class="warns"><summary>${t("warn")} (${w.length})</summary><ul class="errs">${w.slice(0, 8).map(e => `<li>${lineBtn(e.line)}<code>${esc(e.msg)}</code></li>`).join("")}</ul></details>` : ""; };
export const endHtml = e => !e ? "" : `<p class="why"><b>${e.kind === "exit" ? `${t("stopped")} ${esc(e.detail)}` : t(e.kind)}</b>${e.kind !== "exit" && e.detail ? ` <code>${esc(e.detail)}</code>` : ""}${e.at ? " " + lineBtn(e.at) : ""}${e.note ? `<br><code>${esc(e.note)}</code>` : ""}</p>`;
export const runHtml = r => r.build ? errorsHtml(r) : `<div class="out real"><span>${t("actual")}</span>${r.out ? `<pre>${esc(r.out)}</pre>` : `<p>${t("noout")}</p>`}</div>${endHtml(r.end)}${!r.end && r.err ? `<pre>${esc(r.err.slice(0, 1500))}</pre>` : ""}${warnHtml(r)}`;
const netHtml = code => `<div class="fail-box"><p>${t("netErr")}</p><p><a href="${J.link(code)}" target="_blank" rel="noopener">${t("openCE")}</a></p></div>`;
export async function busy(btns, out, label, code, job) {
  btns.forEach(b => b.disabled = true); out.innerHTML = `<p class="dim wait">${label}</p>`;
  try { out.innerHTML = await job(); } catch (e) { console.warn(e); out.innerHTML = netHtml(code); }
  btns.forEach(b => b.disabled = false);
}
export async function submitHtml(e, code, ed) {      // chấm một bài code bằng test
  const r = await J.submit(e, code);
  if (r.build) { ed.mark(r.errors.filter(x => x.file !== "tests").map(x => x.line)); return { build: true, html: errorsHtml(r) }; }
  const ok = r.tests.filter(x => x.ok).length, all = r.tests.length, full = ok === all && ok > 0;
  return { ok, all, full, html: `<div class="${full ? "ok-box" : "fail-box"}"><b>${full ? t("allPass") : `${ok}/${all} ${t("passed")}`}</b></div><ul class="tests">${r.tests.map(x => { const nm = x.name.split("|")[lang() === "en" ? 1 : 0] || x.name;
    return `<li class="${x.ok ? "ok" : "no"}">${icon(x.ok ? "check" : "x", 18)}<div><span>${esc(nm)}${x.hidden ? `<small>${t("hiddenT")}</small>` : ""}</span>${x.ok ? "" : endHtml(x.end) + (x.hidden ? "" : x.fails.slice(0, 3).map(f => `<dl><dt>${t("calls")}</dt><dd><code>${esc(f.expr)}</code></dd><dt>${t("got")}</dt><dd><code>${esc(f.got)}</code></dd><dt>${t("want")}</dt><dd><code>${esc(f.want)}</code></dd></dl>`).join(""))}</div></li>`; }).join("")}</ul>${warnHtml(r)}` };
}

/* ── Nút trên khối code ── */
const codeOf = n => live[n]?.value ?? blocks[n].code;
export async function copy(text, b) {      // chép vào clipboard rồi báo ngay trên nút
  try { await navigator.clipboard.writeText(text); } catch { return; }
  const old = b.innerHTML; b.innerHTML = icon("check", 17); b.classList.add("did"); b.setAttribute("aria-label", t("copied"));
  setTimeout(() => { b.innerHTML = old; b.classList.remove("did"); b.setAttribute("aria-label", t("copy")); }, 1400);
}
export const acts = {
  run: b => { const n = b.dataset.n, code = codeOf(n); busy([b], $(".live", $("#b" + n)), t("running"), code, async () => { const r = await J.run(code, { asan: blocks[n].asan }); if (r.build) live[n]?.mark(r.errors.map(e => e.line)); return runHtml(r); }); },
  asm: b => { const n = b.dataset.n, code = codeOf(n); busy([b], $(".live", $("#b" + n)), t("running"), code, async () => `<pre class="asm" tabindex="0">${esc(await J.asm(code))}</pre>`); },
  edit: b => { const n = b.dataset.n; live[n] = editor($(".src", $("#b" + n)), { value: blocks[n].code, label: t("code"), onRun: () => $(`[data-act=run][data-n="${n}"]`).click() }); b.remove(); },
  copy: b => copy(codeOf(b.dataset.n), b),
  goto: b => { const box = b.closest(".code"); if (box) live[box.id.slice(1)]?.goto(+b.dataset.line); },
};
