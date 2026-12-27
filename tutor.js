// "Hỏi AI" ở mọi nơi: nút có data-ask mở khung chat, kèm đúng phần đang xem làm ngữ cảnh
import { esc } from "./util.js";
import { t, lang } from "./i18n.js";
import * as AI from "./ai.js";
import * as St from "./store.js";
import { safe, failHtml, keyPanel } from "./aiui.js";
import { icon } from "./icons.js";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const box = document.createElement("aside"); box.id = "tutor"; box.hidden = true; box.setAttribute("role", "dialog"); document.body.append(box);
const pop = document.createElement("button"); pop.id = "askpop"; pop.hidden = true; document.body.append(pop);
const chats = {}, given = {};      // given.ex, given.review, given.me: trang tương ứng tự cung cấp ngữ cảnh
let now = null, from = null, picked = null;
export const provide = (k, f) => given[k] = f;

/* ── Lấy chữ của phần đang xem ── */
function text(nodes) {
  return nodes.map(n => {
    const c = n.cloneNode(true);
    c.querySelectorAll("svg,button,.try,.mark,.tag,.other,.steps").forEach(x => x.remove());
    c.querySelectorAll("td,th").forEach(x => x.append(" | ")); c.querySelectorAll("p,li,tr,pre,h2,h3,h4,summary").forEach(x => x.append("\n"));
    return c.matches("button") ? "" : c.textContent;
  }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
const name = h => { const c = h.cloneNode(true); c.querySelectorAll("button").forEach(b => b.remove()); return c.textContent.trim().replace(/^(\d+) /, "$1. "); };
function under(h) {      // từ tiêu đề này tới tiêu đề cùng cấp kế tiếp
  const out = [], stop = h.tagName === "H2" ? "H2" : "H2,H3";
  for (let n = h.nextElementSibling; n && !n.matches(stop); n = n.nextElementSibling) out.push(n);
  return text(out);
}
const topic = () => location.hash.split("/")[3] || "";
const lessonName = () => $("article h1")?.textContent || "";
const near = el => { let n = el; while (n && n.parentElement && !n.parentElement.matches("section")) n = n.parentElement; while (n && !n.matches("h2,h3")) n = n.previousElementSibling; return n; };
function context(b) {
  const k = b.dataset.ask;
  if (given[k]) return given[k](b);
  if (k === "head") { const h = b.parentElement; return { id: `${topic()}:${name(h)}`, topic: topic(), title: name(h), quick: ["qkSimple", "qkCode", "qkAsk", "qkQuiz"], text: `Lesson: ${lessonName()}\nPart: ${name(h)}\n\n${under(h)}` }; }
  if (k === "q") { const q = b.closest(".q"), s = $("summary span", q).textContent; return { id: q.id, topic: q.dataset.t || topic(), title: s, quick: ["qkSimple", "qkWhy", "qkFollow", "qkQuiz"], text: `Lesson: ${lessonName() || q.dataset.t || ""}\nInterview question and its reference answer:\n\n${text([q])}` }; }
  if (k === "code") { const c = b.closest(".code"), h = near(c), out = $(".live", c)?.textContent, ta = $("textarea", c); return { id: topic() + ":" + c.id, topic: topic(), title: t("askCode"), quick: ["qkLines", "qkMachine", "qkBreak"], text: `Lesson: ${lessonName()}\nThe question is about this code:\n\n${ta ? ta.value : $("pre", c).textContent}\n${out ? `\nOutput when run:\n${out}\n` : ""}\nThe part of the lesson it comes from (${h ? name(h) : ""}):\n${h ? under(h) : ""}` }; }
  return null;
}

/* ── Khung chat ── */
const talk = () => chats[now.id] ??= [];
function draw() {
  const T = talk();
  box.setAttribute("aria-label", t("askAi"));
  box.innerHTML = `<div class="tt-h"><div><b>${t("askAi")}</b><p class="dim small">${t("askAbout")}: ${esc(now.title)}</p></div><button data-tt="close" class="bare" aria-label="${t("close")}">${icon("x")}</button></div>
  <div class="tt-b" aria-live="polite">${AI.ready() ? "" : `<p>${t("askNeed")}</p>${keyPanel()}`}${now.pick ? `<blockquote>${esc(now.pick.slice(0, 300))}${now.pick.length > 300 ? "…" : ""}</blockquote>` : ""}
    ${T.map(m => m.role === "user" ? `<div class="me">${esc(m.content)}</div>` : `<div class="ai">${safe(m.content)}</div>`).join("")}
    ${now.wait ? `<p class="dim wait">${t("askWait")}</p>` : ""}${now.err ? `${failHtml(now.err)}<button data-tt="again">${t("mkRetry")}</button>` : ""}
    ${!T.length && AI.ready() ? `<div class="qk">${now.quick.map(k => `<button data-tt="quick">${t(k)}</button>`).join("")}</div>` : ""}</div>
  <form class="tt-f"><textarea rows="2" aria-label="${t("askPh")}" placeholder="${t("askPh")}">${esc(now.draft || "")}</textarea><button class="go" ${now.wait ? "disabled" : ""}>${t("send")}</button></form>`;
  const b = $(".tt-b", box); const last = $$(".me", b).at(-1); b.scrollTop = last ? last.offsetTop - 12 : 0;
}
export function show(c, opener) { now = { draft: "", ...c, id: lang() + ":" + c.id }; from = opener; box.hidden = false; document.body.classList.add("tt"); draw(); $("textarea", box).focus({ preventScroll: true }); }
export function close() { if (box.hidden) return; box.hidden = true; now = null; document.body.classList.remove("tt"); if (from?.isConnected) from.focus({ preventScroll: true }); }
async function answer() {
  const me = now, T = talk(); me.err = null; me.wait = true; draw();
  try { T.push({ role: "assistant", content: await AI.tutor(me, T, lang()) }); } catch (e) { me.err = e; }
  me.wait = false; if (now === me) { me.draft = $("textarea", box).value; draw(); }
}
function send(s) {
  s = s.trim(); if (!s || now.wait) return;
  if (!AI.ready()) return $(".keyin", box)?.focus();
  const T = talk(); if (T.at(-1)?.role === "user") T.pop();      // câu trước chưa được trả lời thì thay bằng câu này
  T.push({ role: "user", content: s }); St.addAsk(now.topic, s); now.draft = ""; answer(); $("textarea", box).value = "";
}
box.addEventListener("submit", e => { e.preventDefault(); send($("textarea", box).value); });
box.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.target.matches("textarea") && matchMedia("(pointer:fine)").matches) { e.preventDefault(); send(e.target.value); } });
box.addEventListener("click", e => { const b = e.target.closest("[data-tt]"); if (!b) return; ({ close, again: answer, quick: () => send(b.textContent) })[b.dataset.tt](); });
document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
document.addEventListener("ai-ready", () => { if (now) { now.err = null; now.draft = $("textarea", box).value; draw(); } });
document.addEventListener("click", e => { const b = e.target.closest("[data-ask]"); if (!b) return; const c = context(b); if (c) show(c, b); });

/* ── Bôi đen đoạn nào hỏi đoạn đó ── */
let wait = 0;
document.addEventListener("selectionchange", () => { clearTimeout(wait); wait = setTimeout(() => {
  const s = getSelection(), str = s.isCollapsed ? "" : s.toString().trim(), el = s.rangeCount && s.getRangeAt(0).commonAncestorContainer, host = (el?.nodeType === 3 ? el.parentElement : el)?.closest?.("article,.p-problem,.p-result,.rv");
  if (str.length < 3 || str.length > 3000 || !host || box.contains(host)) return pop.hidden = true;
  const r = s.getRangeAt(0).getBoundingClientRect(), fine = matchMedia("(pointer:fine)").matches;
  picked = { str, host, el: el.nodeType === 3 ? el.parentElement : el }; pop.textContent = t("askPick"); pop.hidden = false;
  pop.style.cssText = fine ? `left:${Math.min(innerWidth - 230, Math.max(8, r.left))}px;top:${Math.min(innerHeight - 56, Math.max(64, r.bottom + 8))}px` : "left:16px;right:16px;bottom:16px";
}, 250); });
pop.addEventListener("pointerdown", e => e.preventDefault());
pop.addEventListener("click", () => {
  const { str, host, el } = picked, ex = !host.matches("article") && given.ex?.(), h = !ex && near(el), base = ex || { topic: topic(), text: `Lesson: ${lessonName()}\n${h ? `Part: ${name(h)}\n\n${under(h)}` : ""}` };
  pop.hidden = true;
  show({ ...base, id: "pick:" + str.slice(0, 80), title: ex ? base.title : lessonName(), pick: str, quick: ["qkSimple", "qkWhy", "qkCode"], text: `The question is about this selected text:\n"""\n${str}\n"""\n\n${base.text}` }, null);
});
