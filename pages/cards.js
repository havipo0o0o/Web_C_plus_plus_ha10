// Thẻ nhớ: hỏi lại từng câu đúng lúc sắp quên. Nhớ rõ thì lâu mới gặp lại, chưa nhớ thì gặp lại ngay trong buổi
import { md, mdInline } from "../util.js";
import { t, lang } from "../i18n.js";
import { $, all, brief, lesson, url, lvl, typing } from "../core.js";
import { icon } from "../icons.js";
import { sub } from "../ui.js";
import * as St from "../store.js";

const { P } = St, NEW = 10, MAX = 40;      // mỗi ngày 10 câu mới, mỗi buổi tối đa 40 câu
let D = null, flipped = false;

// Câu tới hạn, và câu mới: ưu tiên bài đã học, rồi bài hay bị hỏi
export async function deck(extra = 0) {
  const [S, list] = await Promise.all([brief(), all()]);
  const Q = list.filter(x => S[x.id]).flatMap(x => S[x.id].q.map(([id, level]) => ({ id, level, topic: x.id, rank: P.read[x.id]?.v ? 0 : P.read[x.id] ? 1 : x.must ? 2 : 3 })));
  const due = Q.filter(q => P.c[q.id] && St.dueIn(P.c[q.id]) <= 0).sort((a, b) => P.c[a.id].b - P.c[b.id].b || P.c[a.id].t - P.c[b.id].t);
  const met = Q.filter(q => P.c[q.id] && St.daysAgo(P.c[q.id].f) === 0).length, room = Math.max(0, NEW - met) + extra;
  const fresh = Q.filter(q => !P.c[q.id]).sort((a, b) => a.rank - b.rank).slice(0, room);
  return { due: due.slice(0, MAX), fresh, tomorrow: Q.filter(q => P.c[q.id] && St.dueIn(P.c[q.id]) === 1).length, all: Q };
}
const start = list => { D = { list, i: 0, done: 0, again: 0, n: list.length }; flipped = false; };

export const page = async a => {
  if (a !== "pick") { const d = await deck(); start([...d.due, ...d.fresh]); }
  else {      // bộ câu chọn từ ngân hàng câu hỏi
    let ids = []; try { ids = JSON.parse(sessionStorage.getItem("cpp-deck")) || []; } catch {}
    const Q = Object.fromEntries((await deck()).all.map(q => [q.id, q])); start(ids.map(i => Q[i]).filter(Boolean));
  }
  return `${sub("q", "cards")}<div id="fc" class="fc"><h1>${t("cards")}</h1></div>`;
};
const wait = (id, v) => { const d = St.STEP[St.nextBox(id, v)]; return d ? `${d} ${t(d > 1 ? "days" : "day1")}` : t("again"); };
async function draw() {
  const box = $("#fc"); if (!box) return;
  if (D.i >= D.list.length) return end(box);
  const q = D.list[D.i], L = await lesson(q.topic), c = L.questions.find(x => x.id === q.id); if (!box.isConnected || D.list[D.i] !== q) return;
  box.innerHTML = `<div class="fc-top"><progress max="${D.list.length}" value="${D.i}" aria-label="${t("cards")}"></progress><span>${D.i + 1}/${D.list.length}</span></div>
    <section class="fc-card" tabindex="-1"><p class="fc-meta">${lvl(q.level)}<a href="${url("l", q.topic, "q-" + q.id)}">${mdInline(L.title)}</a></p><h1 class="ask">${mdInline(c.q)}</h1>
    ${flipped ? `<div class="fc-back"><div class="short"><b>${t("q30")}</b>${md(c.short)}</div><h4>${t("mustSay")}</h4><ul>${c.key.map(k => `<li>${mdInline(k)}</li>`).join("")}</ul>${c.trap ? `<aside class="call warn"><b>${t("trap")}</b>${md(c.trap)}</aside>` : ""}<p><a href="${url("l", q.topic, "q-" + q.id)}">${t("inLesson")}</a></p></div>` : `<p class="dim">${t("fcSay")}</p>`}</section>
    <div class="fc-bar">${flipped ? [[0, "fcNo"], [1, "fcSo"], [2, "fcYes"]].map(([v, k]) => `<button data-r="${v}" class="r${v}"><b>${t(k)}</b><small>${wait(q.id, v)}</small></button>`).join("") : `<button class="go big" data-r="flip">${t("flip")}</button>`}</div>
    <p class="keys dim small">${t(flipped ? "fcKeys2" : "fcKeys1")}</p>`;
}
async function end(box) {
  const d = await deck(), n = D.n;
  box.innerHTML = `<section class="fc-card fc-end"><h1>${t(n ? "fcDone" : "fcNone")}</h1><p class="lead">${n ? `${t("fcDid")} ${n} ${t("qs")}. ` : ""}${d.tomorrow ? `${t("fcTom")} ${d.tomorrow} ${t("qs")}.` : t("fcTom0")}</p>
    <div class="row">${d.due.length ? `<button class="go" data-r="due">${t("fcDue")} (${d.due.length})</button>` : ""}<button data-r="more" class="${d.due.length ? "" : "go"}">${t("fcMore")}</button><a class="btn" href="${url("q")}">${t("bank")}</a></div></section>`;
}
const hold = () => $(".fc-card")?.focus({ preventScroll: true });      // vẽ lại thì phím Tab vẫn đi tiếp từ thẻ
async function press(k) {
  if (k === "due") { start((await deck()).due); return draw(); }
  if (k === "more") { const d = await deck(NEW); start(d.fresh.length ? d.fresh : d.due); return draw(); }
  if (k === "flip") { flipped = true; await draw(); return hold(); }
  const q = D.list[D.i], v = +k; St.rate(q.id, v);
  if (v === 0 && D.list.length < D.n * 3) { D.list.push(q); D.again++; }      // chưa nhớ thì hỏi lại cuối buổi
  D.i++; flipped = false; await draw(); hold(); scrollTo(0, 0);
}
const keys = e => {
  if (!$("#fc") || typing(e.target) || e.ctrlKey || e.altKey || e.metaKey || $("dialog[open]") || !$("#tutor").hidden || D.i >= D.list.length) return;
  if (!flipped && (e.key === " " || e.key === "Enter")) { if (e.target.closest("a")) return; e.preventDefault(); press("flip"); }
  else if (flipped && /^[123]$/.test(e.key)) { e.preventDefault(); press(String(e.key - 1)); }
};
export function mount() {
  draw(); $("#fc").onclick = e => { const b = e.target.closest("[data-r]"); if (b) press(b.dataset.r); };
  document.addEventListener("keydown", keys);
}
export const leave = () => document.removeEventListener("keydown", keys);
