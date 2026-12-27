// Tìm ở mọi trang: Ctrl K hoặc phím /. Tìm tên bài, mục, câu hỏi, bài code; cần thì tìm cả trong nội dung
import { esc, fold } from "./util.js";
import { t, lang } from "./i18n.js";
import { $, $$, finder, get, all, url, typing } from "./core.js";
import { icon } from "./icons.js";

const dlg = document.createElement("dialog"); dlg.id = "finder"; document.body.append(dlg);
let on = 0, full = false, turn = 0, texts = {};
const words = s => fold(s).trim().split(/\s+/).filter(Boolean);
// Tô các chữ trùng. fold giữ nguyên số ký tự nên vị trí trong bản đã bỏ dấu dùng được cho bản gốc
function mark(s, w) {
  s = s.normalize("NFC"); const f = fold(s), hit = [];
  for (const x of w) for (let i = f.indexOf(x); i >= 0; i = f.indexOf(x, i + x.length)) hit.push([i, i + x.length]);
  hit.sort((a, b) => a[0] - b[0]); let out = "", at = 0;
  for (const [a, b] of hit) { if (a < at) continue; out += esc(s.slice(at, a)) + `<mark>${esc(s.slice(a, b))}</mark>`; at = b; }
  return out + esc(s.slice(at));
}
const plain = s => s.replace(/[`*]/g, "");
const group = (k, list) => list.length ? `<h3>${t(k)}</h3><ul>${list.join("")}</ul>` : "";
const row = (href, ic, main, sub) => `<li><a href="${href}">${icon(ic, 18)}<span>${main}${sub ? `<small>${sub}</small>` : ""}</span></a></li>`;
async function results(q) {
  const w = words(q), D = await finder(), has = s => { const f = fold(s); return w.every(x => f.includes(x)); }, top = s => { const f = fold(s); return w.some(x => f.startsWith(x)) ? 0 : w.some(x => new RegExp(`(^|[^a-z0-9])${x.replace(/[^\w]/g, "\\$&")}`).test(f)) ? 1 : 2; };
  if (!w.length) return group("fPages", [["", "book", "lessons"], ["q", "help", "bank"], ["cards", "cards", "cards"], ["code", "code", "practice"], ["play", "term", "play"], ["mock", "mic", "mock"], ["ref", "sheet", "ref"]].map(([p, ic, k]) => row(url(...(p ? [p] : [])), ic, t(k))));
  if (full) return fullText(w);
  const tags = Object.fromEntries((await all()).map(x => [x.id, x.vi + " " + x.en + " " + (x.tags || "")])), sort = a => a.sort((x, y) => x[0] - y[0]).map(x => x[1]);
  const L = sort(D.filter(x => tags[x.id] !== undefined && has(x.title + " " + tags[x.id])).map(x => [top(x.title), row(url("l", x.id), "book", mark(x.title, w))]));
  const parts = sort(D.flatMap(x => x.s.filter(s => has(s[1])).map(s => [top(s[1]), row(url(...(x.id === "ref" ? ["ref"] : ["l", x.id]), s[0]), x.id === "ref" ? "sheet" : "book", mark(plain(s[1]), w), esc(x.title))])));
  const Q = sort(D.flatMap(x => x.q.filter(q => has(q[2])).map(q => [top(q[2]), row(url("l", x.id, "q-" + q[0]), "help", mark(plain(q[2]), w), esc(x.title))])));
  const E = sort(D.flatMap(x => x.e.filter(e => has(e[2])).map(e => [top(e[2]), row(url("code", x.id, e[0]), "code", mark(e[2], w), esc(x.title))])));
  const n = L.length + parts.length + Q.length + E.length;
  return (n ? group("fLesson", L.slice(0, 6)) + group("fPart", parts.slice(0, 8)) + group("bankNav", Q.slice(0, 10)) + group("exs", E.slice(0, 8)) : `<p class="empty">${t("fNone")}</p>`) + `<button id="fulltext">${icon("search", 17)}${t("fFull")}</button>`;
}
// Tìm trong toàn bộ nội dung: tải mọi bài của ngôn ngữ đang dùng (một lần), chỉ khi được yêu cầu
async function fullText(w) {
  const l = lang(), ids = (await all()).map(x => x.id);
  texts[l] ??= (await Promise.all(ids.map(async id => {
    const s = await get(`content/${l}/${id}.md`), name = s.match(/^# (.+)$/m)[1]; let k = -1;
    return s.split(/^(?=## |### \[)/m).slice(1).map(p => { const h = p.slice(0, p.indexOf("\n")), q = h.match(/^### \[([\w-]+)\] \[\w+\] (.+)$/); if (!q) k++;
      return { href: ["l", id, q ? "q-" + q[1] : "s" + k], name, head: plain(q ? q[2] : h.slice(3)), text: p.slice(h.length).replace(/^```.*$|^@\w+|^#+ .*$|^\|[\s:|-]+$/gm, " ").replace(/[`*|>]/g, " ").replace(/\]\([^)]*\)/g, " ").replace(/\s+/g, " ").normalize("NFC") }; });
  }))).flat().map(x => ({ ...x, f: fold(x.head + " " + x.text) }));
  const hit = texts[l].filter(x => w.every(y => x.f.includes(y)));
  return hit.length ? group("fText", hit.slice(0, 40).map(x => { const f = fold(x.text), i = Math.max(0, Math.min(...w.map(y => f.indexOf(y)).filter(i => i >= 0), f.length)), a = i > 50 ? x.text.indexOf(" ", i - 50) + 1 : 0;
    return row(url(...x.href), "book", mark(x.head, w), `${esc(x.name)}<br>${a ? "…" : ""}${mark(x.text.slice(a, a + 150), w)}…`); })) : `<p class="empty">${t("fNone")}</p>`;
}
const pick = k => { const A = $$("a,#fulltext", dlg); if (!A.length) return; on = (k + A.length) % A.length; A.forEach((a, i) => a.classList.toggle("on", i === on)); A[on].scrollIntoView({ block: "nearest" }); };
async function draw() {
  const me = ++turn, q = $("input", dlg).value, out = $(".fd-out", dlg); if (full && !texts[lang()]) out.innerHTML = `<p class="dim wait">${t("fLoad")}</p>`;
  try { const h = await results(q); if (me === turn) { out.innerHTML = h; out.scrollTop = 0; pick(0); } } catch (e) { console.warn(e); if (me === turn) out.innerHTML = `<p class="fail-box">${t("loadErr")}</p>`; }
}
export function open() {
  if (dlg.open) return; full = false;
  dlg.setAttribute("aria-label", t("find"));
  dlg.innerHTML = `<div class="fd-in">${icon("search")}<input type="search" placeholder="${t("findPh")}" aria-label="${t("findPh")}" autocomplete="off" spellcheck="false"><button class="bare" data-x aria-label="${t("close")}">${icon("x")}</button></div><div class="fd-out"></div>`;
  dlg.showModal(); $("input", dlg).focus(); draw();
}
export const close = () => dlg.open && dlg.close();
dlg.addEventListener("input", () => { full = false; draw(); });
dlg.addEventListener("click", e => { if (e.target === dlg || e.target.closest("[data-x]") || e.target.closest("a")) close(); else if (e.target.closest("#fulltext")) { full = true; draw(); $("input", dlg).focus(); } });
dlg.addEventListener("keydown", e => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); pick(on + (e.key === "ArrowDown" ? 1 : -1)); }
  else if (e.key === "Enter" && e.target.matches("input") && !e.isComposing) { e.preventDefault(); $(".on", dlg)?.click(); }
});
document.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); }
  else if (e.key === "/" && !typing(e.target) && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); open(); }
});
