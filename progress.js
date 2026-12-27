// Tổng quan tiến độ ở trang đầu: đã học gì, yếu ở đâu, AI khuyên ôn gì
import { esc, mdInline } from "./util.js";
import { t, lang, LEVEL } from "./i18n.js";
import { meter } from "./ui.js";
import * as AI from "./ai.js";
import * as St from "./store.js";
import { safe, safeIn, ul, failHtml, keyPanel, when } from "./aiui.js";
import { provide } from "./tutor.js";

const { P } = St, $ = (s, r = document) => r.querySelector(s);
let C, waiting = false, err = null, wide = false;
export const init = c => C = c;
const mean = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null;
const setup = x => x && (x.n || x.ok || x.h || x.s || x.an?.r);

// Xong: tự đánh dấu, hoặc đã chắc mọi câu và qua mọi bài code
function count(id, s) {
  const sure = s.q.filter(([k]) => P.q[k] === 1).length, ok = s.e.filter(e => P.ex[e.id]?.ok).length;
  return { sure, ok, read: !!P.read[id]?.v || (sure === s.q.length && ok === s.e.length) };
}
// Tóm tắt từng bài từ dữ liệu trên máy, không cần AI
export function digest(S, topics) {
  return topics.filter(x => S[x.id]).map(x => {
    const s = S[x.id], q = s.q.map(([id, level]) => ({ id, level, v: P.q[id], g: P.g[id] || [] })), e = s.e.map(e => ({ ...e, p: P.ex[e.id] || {} }));
    const weakQ = q.filter(y => y.v === 0 || (y.g[0] && y.g[0].s < 6)), marks = q.flatMap(y => y.g.slice(0, 1).map(z => z.s)), avg = mean(marks);
    const stuck = e.filter(y => !y.p.ok && y.p.n >= 2), peeked = e.filter(y => y.p.s && !y.p.ok), an = e.filter(y => y.p.an?.r && y.p.an.r.score < 6);
    return { ...x, q, e, weakQ, avg, stuck, an, ...count(x.id, s),
      bad: weakQ.length * 2 + (avg !== null && avg < 7 ? 7 - avg : 0) + stuck.length * 2 + peeked.length + an.length * 1.5, used: !!P.read[x.id] || q.some(y => y.v !== undefined || y.g.length) || e.some(y => setup(y.p)) };
  });
}
const linkQ = (topic, id, s) => `<li><a href="${C.url("l", topic, "q-" + id)}">${mdInline(s)}</a></li>`;
const why = d => [d.weakQ.length && `${d.weakQ.length} ${t("wyQ")}`, d.avg !== null && d.avg < 7 && `${t("wyAvg")} ${d.avg}/10`, d.stuck.length && `${d.stuck.length} ${t("wyEx")}`, d.an.length && `${d.an.length} ${t("wyAn")}`].filter(Boolean).join(", ") || t("wyPeek");
export async function overview() {
  const [S, { groups }] = await Promise.all([C.brief(), C.index()]), topics = groups.flatMap(g => g.topics), D = digest(S, topics);
  const nm = Object.fromEntries(topics.map(x => [x.id, x[lang()]])), worst = D.filter(d => d.bad > 0).sort((a, b) => b.bad - a.bad).slice(0, 3);
  const plan = P.plan && { ...P.plan, redo: P.plan.redo.filter(x => S[x.topic]) }, need = [...new Set([...worst.map(d => d.id), ...(plan?.redo || []).map(x => x.topic)])];
  const L = Object.fromEntries(await Promise.all(need.map(async id => [id, await C.lesson(id).catch(() => null)])));
  const qText = (topic, id) => L[topic]?.questions.find(q => q.id === id)?.q, sum = f => D.reduce((n, d) => n + f(d), 0);
  const all = Object.values(P.g).map(g => g[0]?.s).filter(n => n !== undefined), done = sum(d => +d.read), doing = sum(d => +(d.used && !d.read)), pc = n => `${Math.round(n / D.length * 1000) / 10}%`;
  const stat = (a, b) => `<div><strong>${a}</strong><span>${b}</span></div>`, used = D.some(d => d.used) || P.hist.length;
  // Mức sẵn sàng: bao nhiêu câu của từng cấp độ bạn đã chắc
  const lv = Object.keys(LEVEL).map(l => { const q = D.flatMap(d => d.q).filter(q => q.level === l); return [LEVEL[l], q.filter(x => x.v === 1).length, q.length, l]; });
  provide("me", () => ({ id: "me", topic: "", title: t("me"), quick: ["qkToday", "qkWeak", "qkReady"], text: `The learner's progress log. Topics in the site: ${D.map(d => nm[d.id]).join(", ")}.\n\n${JSON.stringify(rows(D, {})).slice(0, 11000)}\n${plan ? `\nLast advice given: ${plan.sum}` : ""}` }));
  return `<h2>${t("me")}</h2><div class="me-2"><div><p class="ov"><strong>${done}/${D.length}</strong> ${t("stRead")}${doing ? `, <b class="ps doing">${doing} ${t("ovDoing")}</b>` : ""}</p>
  <div class="pbar" role="img" aria-label="${done}/${D.length} ${t("stRead")}, ${doing} ${t("ovDoing")}"><i class="done" style="width:${pc(done)}"></i><i class="doing" style="width:${pc(doing)}"></i></div>
  <div class="stats" ${used ? "" : "hidden"}>${stat(`${sum(d => d.sure)}/${sum(d => d.q.length)}`, t("stSure"))}${stat(`${sum(d => d.ok)}/${sum(d => d.e.length)}`, t("stEx"))}${stat(mean(all) ?? "–", t("stAvg"))}${stat(P.hist.length, t("stMock"))}${stat(`${St.daysIn(14)}/14`, t("stDays"))}</div>${used ? "" : `<p class="dim">${t("meNew")}</p>`}</div>
  <div class="ready"><h3>${t("lvReady")}</h3>${lv.map(([n, a, b, l]) => `<p><span>${n}</span>${meter(a, b, l)}<small>${a}/${b}</small></p>`).join("")}<p class="dim small">${t("lvNote")}</p></div></div>
  ${worst.length ? `<h3>${t("redo")}</h3><ul class="weak">${worst.map(d => `<li><a href="${C.url("l", d.id)}">${esc(nm[d.id])}</a><span class="dim">${esc(why(d))}</span>${d.weakQ.length ? `<ul>${d.weakQ.slice(0, 3).map(q => linkQ(d.id, q.id, qText(d.id, q.id) || q.id)).join("")}</ul>` : ""}${d.stuck.length ? `<ul>${d.stuck.slice(0, 2).map(e => `<li><a href="${C.url("code", d.id, e.id)}">${esc(e["title." + lang()])}</a></li>`).join("")}</ul>` : ""}</li>`).join("")}</ul>` : ""}
  <details class="own" id="adv" ${wide ? "open" : ""}><summary>${t("advH")}</summary>${plan ? `<p class="dim small">${when(plan.t)}</p>${safe(plan.sum)}${plan.redo.length ? `<h3>${t("sumWeak")}</h3><ul class="weak">${plan.redo.map(x => `<li><a href="${C.url("l", x.topic, "s" + x.part)}">${esc(nm[x.topic])}${L[x.topic]?.parts[x.part] ? `: ${esc(L[x.topic].parts[x.part].head.replace(/^\d+\.\s*/, ""))}` : ""}</a><span>${safeIn(x.why)}</span>${x.ids.length ? `<ul>${x.ids.filter(i => qText(x.topic, i)).map(i => linkQ(x.topic, i, qText(x.topic, i))).join("")}</ul>` : ""}</li>`).join("")}</ul>` : ""}${plan.next.length ? `<h3>${t("sumPlan")}</h3>${ul(plan.next)}` : ""}` : `<p>${t("advSub")}</p>`}
  ${err ? failHtml(err) : ""}${AI.ready() ? "" : keyPanel()}<div class="row"><button class="go" data-me="advise" ${waiting ? "disabled" : ""}>${t(waiting ? "mkGrading" : plan ? "advAgain" : "advBtn")}</button>${AI.ready() ? `<button data-ask="me">${t("askAi")}</button>` : ""}<span class="dim small">${t("sumAskNote")}</span></div></details>`;
}
async function draw() { const R = $("#me"); if (!R) return; const h = await overview(); if (R.isConnected) R.innerHTML = h; }
// Trạng thái của một bài trong danh sách: new, doing hoặc done, cùng số câu đã chắc và số bài code đã qua
export function state(id, s) {
  const d = digest({ [id]: s }, [{ id }])[0];
  return { k: d.read ? "done" : d.used ? "doing" : "new", sure: d.sure, qn: d.q.length, ok: d.ok, en: d.e.length };
}

// Nhật ký gọn gửi cho AI: chỉ những bài đã đụng tới
function rows(D, en, sec = {}) {
  return { totals: { lessonsRead: D.filter(d => d.read).length, lessons: D.length, daysStudiedInLast14: St.daysIn(14) },
    topics: D.filter(d => d.used).sort((a, b) => b.bad - a.bad).map(d => ({ topic: d.id, sections: sec[d.id], read: d.read, markedSolid: d.sure, questions: d.q.filter(q => q.v === 0 || q.g.length).map(q => ({ id: q.id, level: q.level, question: en[q.id], marked: q.v === 0 ? "review again" : q.v === 1 ? "solid" : undefined, scores: q.g.map(g => g.s), missing: q.g[0]?.m })),
      exercises: d.e.filter(e => setup(e.p)).map(e => ({ title: e["title.en"], level: e.level, passed: e.p.ok, submissions: e.p.n, hints: e.p.h, sawSolution: e.p.s, analysisScore: e.p.an?.r?.score })) })),
    interviews: P.hist.slice(0, 8).map(h => ({ level: h.level, kind: h.kind, score: h.avg, english: h.en })), askedTutor: P.asks.slice(0, 15).map(a => ({ topic: a.topic, question: a.q })) };
}
async function advise() {
  if (!AI.ready()) return $("#adv .keyin")?.focus();
  waiting = wide = true; err = null; await draw();
  try {
    const [S, { groups }] = await Promise.all([C.brief(), C.index()]), D = digest(S, groups.flatMap(g => g.topics)), used = D.filter(d => d.q.some(q => q.v === 0 || q.g.length)).slice(0, 14);
    const LE = await Promise.all(used.map(d => C.lesson(d.id, "en"))), en = Object.fromEntries(LE.flatMap(l => l.questions.map(q => [q.id, q.q])));
    const sec = Object.fromEntries(LE.map((l, i) => [used[i].id, l.parts.map((p, k) => `${k}: ${p.head.replace(/^\d+\. /, "")}`)]));
    St.setPlan(await AI.advise(rows(D, en, sec), D.map(d => d.id), lang()));
  } catch (e) { err = e; }
  waiting = false; draw();
}
document.addEventListener("click", e => { if (e.target.closest("[data-me=advise]")) advise(); });
document.addEventListener("toggle", e => { if (e.target.id === "adv") wide = e.target.open; }, true);
document.addEventListener("ai-ready", () => { err = null; draw(); });
