// Trang bài học: danh sách bài bên trái, nội dung ở giữa, mục lục bên phải
import { esc, md, mdInline } from "../util.js";
import { t, lang } from "../i18n.js";
import { $, $$, index, brief, all, lesson, exercises, url, calm } from "../core.js";
import { icon } from "../icons.js";
import * as St from "../store.js";
import * as Me from "../progress.js";
import { qRow, qBody } from "../questions.js";
import { exRow } from "./code.js";

const { P } = St;
let timer = 0, spy = null;
const readBtn = id => { const v = P.read[id]?.v; return `<button data-act="read" data-id="${id}" class="${v ? "" : "go"} big" aria-pressed="${!!v}">${v ? icon("check", 18) : ""}${t(v ? "readOn" : "readOff")}</button>`; };
const title = h => { const m = h.match(/^(\d+)\. (.*)$/); return m ? `<span class="no">${m[1]}</span> ${esc(m[2])}` : esc(h); };
// Thời gian đọc: khoảng 200 chữ mỗi phút, và 15 dòng code mỗi phút
const mins = L => { let lines = 0; const words = L.parts.map(p => p.body.replace(/^```[\s\S]*?^```/gm, c => { lines += c.split("\n").length - 2; return ""; })).join(" ").split(/\s+/).length; return Math.max(5, Math.round(words / 200 + lines / 15)); };

export async function page(id) {
  const list = await all(), i = list.findIndex(x => x.id === id), me = list[i];
  if (!me) return `<h1>${t("notFound")}</h1><p><a href="${url()}">${t("back")}</a></p>`;
  const [L, O, E] = await Promise.all([lesson(id), lesson(id, lang() === "vi" ? "en" : "vi"), exercises(id)]);
  St.setLast(id);
  const heads = [...L.parts.map((p, k) => [`s${k}`, p.head]), ["ex", t("tryCode")], ["note", t("noteH")]], at = P.at[id] && !P.read[id]?.v && L.parts[P.at[id]];
  const toc = `<ol>${heads.map(([a, h]) => `<li><button data-act="jump" data-to="${a}">${title(h)}</button></li>`).join("")}</ol>`;
  const link = (x, k) => x ? `<a class="${k}" href="${url("l", x.id)}"><small>${t(k)}</small><span>${esc(x[lang()])}</span></a>` : "<span></span>";
  return `<div class="lesson ${me.color}"><article>
    <nav class="crumb" aria-label="${t("crumb")}"><a href="${url()}">${t("lessons")}</a><span>${esc(me.group[lang()])}</span></nav>
    <h1>${esc(L.title)}</h1><p class="hook">${mdInline(L.hook)}</p>
    <p class="meta">${mins(L)} ${t("minRead")}<span>${L.questions.length} ${t("qs")}</span><span>${E.length} ${t("exs")}</span></p>
    ${at ? `<p class="resume"><a href="${url("l", id, "s" + P.at[id])}">${icon("down", 17)}${t("resume")}: ${esc(at.head)}</a></p>` : ""}
    <details class="toc-m"><summary><span id="where">${t("toc")}</span>${icon("down", 18)}</summary>${toc}</details>
    ${L.parts.map((p, k) => `<section id="s${k}" class="${p.kind || ""}"><h2>${title(p.head)}</h2>${md(p.body)}${p.quiz ? `<div class="row qtools"><button data-act="dual" aria-pressed="false">${t("dual")}</button><button data-act="open">${t("openAll")}</button></div>${L.questions.map(q => qRow(id, q.id, q.level, q.q, qBody(q, O.questions.find(o => o.id === q.id) || q))).join("")}` : ""}</section>`).join("")}
    <section id="ex"><h2>${t("tryCode")}</h2><ul class="exs">${E.map(e => exRow(e)).join("")}</ul></section>
    <section id="note"><h2>${t("noteH")}</h2><label class="fld"><span class="dim">${t("noteSub")}</span><textarea rows="4" data-note="${id}">${esc(P.note[id]?.s || "")}</textarea></label></section>
    <div class="row" id="read">${readBtn(id)}</div>
    <nav class="pn">${link(list[i - 1], "prev")}${link(list[i + 1], "next")}</nav></article>
    <nav class="toc" aria-label="${t("toc")}"><b>${t("toc")}</b>${toc}</nav></div>`;
}

/* ── Danh sách bài bên trái: nhóm đang học mở sẵn, các nhóm khác nhớ trạng thái ── */
const opened = new Set();
async function side(cur) {
  const [{ groups }, S] = await Promise.all([index(), brief()]);
  $("#side").innerHTML = groups.map(g => {
    const T = g.topics.filter(x => S[x.id]), st = T.map(x => Me.state(x.id, S[x.id])), mine = T.some(x => x.id === cur);
    return `<details class="sg ${g.color}" data-g="${g.color}" ${mine || opened.has(g.color) ? "open" : ""}><summary><span>${esc(g[lang()])}</span><small>${st.filter(s => s.k === "done").length}/${T.length}</small></summary><ol>${T.map((x, i) => `<li><a href="${url("l", x.id)}" class="${st[i].k}" ${x.id === cur ? 'aria-current="page"' : ""}><i>${st[i].k === "done" ? icon("check", 13) : ""}</i>${esc(x[lang()])}</a></li>`).join("")}</ol></details>`;
  }).join("");
  $$("#side details").forEach(d => d.ontoggle = () => d.open ? opened.add(d.dataset.g) : opened.delete(d.dataset.g));
  const a = $("#side [aria-current]"), box = $("#side"); if (a) { const y = a.offsetTop; if (y < box.scrollTop + 60 || y > box.scrollTop + box.clientHeight - 60) box.scrollTop = y - box.clientHeight / 2; }
}

/* ── Sau khi vẽ: nút hỏi AI ở từng mục, theo dõi vị trí đang đọc ── */
const KEYS = { "Là gì": "what", "What it is": "what", "Cách dùng": "use", "How to use it": "use", "Bên dưới": "under", "Under the hood": "under", "Khi nào dùng": "when", "When to use it": "when", "Lỗi hay gặp": "pit", "Common mistakes": "pit" };
export function heads(root = document) {
  $$("article section > h2, article section > h3", root).forEach(h => {
    if (["ex", "note"].includes(h.parentElement.id)) return;
    const k = KEYS[h.textContent.trim()]; if (k) h.dataset.k = k;
    h.insertAdjacentHTML("beforeend", ` <button class="ha" data-ask="head" aria-label="${t("askAi")}" title="${t("askAi")}">${icon("chat", 17)}</button>`);
  });
}
// Mục đang đọc: tô trong mục lục, hiện tên trên thanh dính ở màn hình nhỏ, và vạch tiến độ đọc trên cùng
export function watch(save) {
  const S = $$("article > section"), bar = $("#bar"); let cur = -1, ask = 0;
  const go = () => {
    ask = 0; if (!S[0]?.isConnected) return;
    const k = Math.max(0, S.findLastIndex(s => s.getBoundingClientRect().top < 140)), end = document.documentElement.scrollHeight - innerHeight;
    if (bar) bar.style.transform = `scaleX(${end > 0 ? Math.min(1, scrollY / end) : 0})`;
    if (k === cur || scrollY < 60 && cur < 0) return; cur = k;
    $$(".toc button, .toc-m button").forEach(b => b.dataset.to === S[k].id ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"));
    const on = $(".toc [aria-current]"), box = $(".toc"); if (on && box) { const y = on.offsetTop; if (y < box.scrollTop + 40 || y > box.scrollTop + box.clientHeight - 40) box.scrollTop = y - box.clientHeight / 2; }
    const w = $("#where"), h = $("h2", S[k]); if (w && h) { const c = h.cloneNode(true); $$("button", c).forEach(b => b.remove()); w.innerHTML = c.innerHTML; }
    save?.(S[k].id);
  };
  spy = () => ask ||= requestAnimationFrame(go);
  addEventListener("scroll", spy, { passive: true }); go();
}
export function mount(id) {
  if (!$("article")) return;
  side(id).catch(e => console.warn(e)); heads();
  timer = setTimeout(St.start, 15000, id);
  watch(s => { const k = +s.slice(1); if (k > 0) St.setAt(id, k); });      // s3 là mục 3; ex và note không tính
}
export function leave() { clearTimeout(timer); if (spy) removeEventListener("scroll", spy); spy = null; const b = $("#bar"); if (b) b.style.transform = "scaleX(0)"; }

document.addEventListener("input", e => { const id = e.target.dataset?.note; if (id) St.setNote(id, e.target.value); });
export const acts = {
  read: b => { const id = b.dataset.id; St.setRead(id, P.read[id]?.v ? 0 : 1); $("#read").innerHTML = readBtn(id); side(id); },
  // Nhảy xa thì tới thẳng, cuộn mượt qua cả bài chỉ làm mất thời gian
  jump: b => { const s = $("#" + b.dataset.to); s.scrollIntoView({ behavior: calm() || Math.abs(s.getBoundingClientRect().top) > 2500 ? "auto" : "smooth" }); const m = $(".toc-m"); if (m) m.open = false; },
};
