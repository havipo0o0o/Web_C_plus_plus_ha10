// Trang Tiến độ: đã học gì, yếu ở đâu, AI khuyên ôn gì, mã code và đồng bộ
import { esc, mdInline } from "./util.js";
import { t, lang } from "./i18n.js";
import * as AI from "./ai.js";
import * as St from "./store.js";
import { UPLOAD } from "./config.js";
import { safe, safeIn, ul, failHtml, linkText, keyPanel, when } from "./aiui.js";
import { provide } from "./tutor.js";

const { P } = St, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
let C, root = null, waiting = false, err = null, sealed = null;
export const init = c => C = c;
const mean = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null;
const setup = x => x && (x.n || x.ok || x.h || x.s || x.an?.r);

// Tóm tắt từng bài từ dữ liệu trên máy, không cần AI
export function digest(S, topics) {
  return topics.filter(x => S[x.id]).map(x => {
    const s = S[x.id], q = s.q.map(([id, level]) => ({ id, level, v: P.q[id], g: P.g[id] || [] })), e = s.e.map(e => ({ ...e, p: P.ex[e.id] || {} }));
    const weakQ = q.filter(y => y.v === 0 || (y.g[0] && y.g[0].s < 6)), marks = q.flatMap(y => y.g.slice(0, 1).map(z => z.s)), avg = mean(marks);
    const stuck = e.filter(y => !y.p.ok && y.p.n >= 2), peeked = e.filter(y => y.p.s && !y.p.ok), an = e.filter(y => y.p.an?.r && y.p.an.r.score < 6);
    return { ...x, q, e, weakQ, avg, stuck, an, read: !!P.read[x.id]?.v, sure: q.filter(y => y.v === 1).length, ok: e.filter(y => y.p.ok).length,
      bad: weakQ.length * 2 + (avg !== null && avg < 7 ? 7 - avg : 0) + stuck.length * 2 + peeked.length + an.length * 1.5, used: q.some(y => y.v !== undefined || y.g.length) || e.some(y => setup(y.p)) || !!P.read[x.id]?.v };
  });
}
export const page = async () => `<div id="me"></div>`;
export async function mount() { root = $("#me"); await draw(); }
const linkQ = (topic, id, s) => `<li><a href="${C.url("l", topic, "q-" + id)}">${mdInline(s)}</a></li>`;
async function draw() {
  const R = root, [S, { groups }] = await Promise.all([C.brief(), C.index()]), topics = groups.flatMap(g => g.topics.map(x => ({ ...x, color: g.color }))), D = digest(S, topics);
  const nm = Object.fromEntries(topics.map(x => [x.id, x[lang()]])), worst = D.filter(d => d.bad > 0).sort((a, b) => b.bad - a.bad).slice(0, 5), fresh = D.filter(d => !d.read && !d.used).slice(0, 3);
  const plan = P.plan && { ...P.plan, redo: P.plan.redo.filter(x => S[x.topic]) }, need = [...new Set([...worst.map(d => d.id), ...(plan?.redo || []).map(x => x.topic)])];
  const L = Object.fromEntries(await Promise.all(need.map(async id => [id, await C.lesson(id)])));
  if (root !== R || !R.isConnected) return;
  const qText = (topic, id) => L[topic]?.questions.find(q => q.id === id)?.q, sum = (f, k) => D.reduce((n, d) => n + (k ? d[k].length : f(d)), 0);
  const all = Object.values(P.g).map(g => g[0]?.s).filter(n => n !== undefined), stat = (a, b) => `<div><strong>${a}</strong><span>${b}</span></div>`;
  const why = d => [d.weakQ.length && `${d.weakQ.length} ${t("wyQ")}`, d.avg !== null && d.avg < 7 && `${t("wyAvg")} ${d.avg}/10`, d.stuck.length && `${d.stuck.length} ${t("wyEx")}`, d.an.length && `${d.an.length} ${t("wyAn")}`].filter(Boolean).join(", ") || t("wyPeek");
  R.innerHTML = `<h1>${t("me")}</h1><p class="lead">${t("meSub")}</p><p id="syncline" class="dim">${syncLine()}</p>
  <div class="stats">${stat(`${sum(d => +d.read)}/${D.length}`, t("stRead"))}${stat(`${sum(d => d.sure)}/${sum(0, "q")}`, t("stSure"))}${stat(`${sum(d => d.ok)}/${sum(0, "e")}`, t("stEx"))}${stat(mean(all) ?? "–", t("stAvg"))}${stat(P.hist.length, t("stMock"))}${stat(`${St.daysIn(14)}/14`, t("stDays"))}</div>
  <h2>${t("redo")}</h2>${worst.length ? `<ul class="weak">${worst.map(d => `<li><a href="${C.url("l", d.id)}">${esc(nm[d.id])}</a><span class="dim">${esc(why(d))}</span>${d.weakQ.length ? `<ul>${d.weakQ.slice(0, 3).map(q => linkQ(d.id, q.id, qText(d.id, q.id) || q.id)).join("")}</ul>` : ""}${d.stuck.length ? `<ul>${d.stuck.slice(0, 2).map(e => `<li><a href="${C.url("code", d.id, e.id)}">${esc(e["title." + lang()])}</a></li>`).join("")}</ul>` : ""}</li>`).join("")}</ul>` : `<p>${t("redoNone")}</p>`}
  ${fresh.length ? `<h2>${t("newNext")}</h2><ul class="weak">${fresh.map(d => `<li><a href="${C.url("l", d.id)}">${esc(nm[d.id])}</a></li>`).join("")}</ul>` : ""}
  <h2>${t("advH")}</h2><div id="adv">${plan ? `<p class="dim small">${when(plan.t)}</p>${safe(plan.sum)}${plan.redo.length ? `<h3>${t("sumWeak")}</h3><ul class="weak">${plan.redo.map(x => `<li><a href="${C.url("l", x.topic, "s" + x.part)}">${esc(nm[x.topic])}: ${esc(L[x.topic].parts[x.part].head.replace(/^\d+\.\s*/, ""))}</a><span>${safeIn(x.why)}</span>${x.ids.length ? `<ul>${x.ids.filter(i => qText(x.topic, i)).map(i => linkQ(x.topic, i, qText(x.topic, i))).join("")}</ul>` : ""}</li>`).join("")}</ul>` : ""}${plan.next.length ? `<h3>${t("sumPlan")}</h3>${ul(plan.next)}` : ""}` : `<p>${t("advSub")}</p>`}</div>
  ${err ? failHtml(err) : ""}${AI.ready() ? "" : keyPanel()}<div class="row"><button class="go" data-me="advise" ${waiting ? "disabled" : ""}>${t(waiting ? "mkGrading" : plan ? "advAgain" : "advBtn")}</button>${AI.ready() ? `<button data-ask="me">${t("askAi")}</button>` : ""}<span class="dim small">${t("sumAskNote")}</span></div>
  <h2>${t("byTopic")}</h2><div class="scroll" tabindex="0"><table class="tp"><thead><tr><th>${t("filterTopic")}</th><th>${t("tpRead")}</th><th>${t("stSure")}</th><th>${t("stAvg")}</th><th>${t("stEx")}</th></tr></thead><tbody>${D.map(d => `<tr class="${d.used ? "" : "dim"}"><td><a href="${C.url("l", d.id)}">${esc(nm[d.id])}</a></td><td>${d.read ? "✓" : "–"}</td><td>${d.sure}/${d.q.length}</td><td>${d.avg ?? "–"}</td><td>${d.ok}/${d.e.length}</td></tr>`).join("")}</tbody></table></div>
  <h2 id="sync">${t("syncH")}</h2>${syncBox()}`;
  provide("me", () => ({ id: "me", topic: "", title: t("me"), quick: ["qkToday", "qkWeak", "qkReady"], text: `The learner's progress log. Topics in the site: ${D.map(d => nm[d.id]).join(", ")}.\n\n${JSON.stringify(rows(D, {})).slice(0, 11000)}\n${plan ? `\nLast advice given: ${plan.sum}` : ""}` }));
}
const syncLine = () => St.hasPass() && !St.linked() ? t("pf_" + (St.state.file || "wait")) : !St.linked() ? t("syncLocal") : St.state.err ? `${t("syncErr")} ${linkText({ kind: St.state.err })}` : St.state.at ? `${t("syncAt")} ${when(St.state.at)}` : t("syncing");
const rem = `<label class="ck"><input type="checkbox" class="rem" checked> `;
const login = () => `<p>${t(St.hasPass() ? "lkSubCode" : St.unlocked() ? "lkSubPass" : "lkSub")}</p><label class="fld">${t("lkCode")}<input type="password" class="keyin codein" autocomplete="current-password" autocapitalize="off" spellcheck="false"></label>${rem}${t("keyRemember")}</label><div class="row"><button class="go" data-me="open">${t("lkOpen")}</button></div><div id="lknew"></div>`;
const fileSteps = () => St.state.file === "same" || St.linked() ? "" : `<ol><li><button class="go" data-me="pfile">${t("pfDown")}</button></li><li>${t("pfUp")} <a href="${UPLOAD}" target="_blank" rel="noopener">${t("ownUpLink")}</a></li></ol>`;
const syncBox = () => `<div class="keybox">${St.unlocked() || St.hasPass() ? `${St.unlocked() ? `<p>${t(St.linked() ? "lkOn" : "lkOnAi")}</p>` : ""}${St.hasPass() ? `<p>${t("pfOn")} ${t("pf_" + (St.state.file || "wait"))}</p>${fileSteps()}` : ""}${St.linked() || (St.unlocked() && St.hasPass()) ? "" : login()}<div class="row">${St.linked() ? `<button class="go" data-me="sync">${t("lkSync")}</button>` : ""}<button data-me="out">${t("lkOut")}</button><button data-me="askwipe">${t("lkWipe")}</button></div>`
  : login()}<p class="bad" id="lkmsg" role="status"></p></div>
  <h3>${t("fileH")}</h3><p>${t("fileSub")}</p><div class="row"><button data-me="save">${t("fileSave")}</button><button data-me="load">${t("fileLoad")}</button><input type="file" id="pfile" accept=".json,application/json" hidden></div><p id="filemsg" class="dim" role="status"></p>
  <details class="own" ${sealed ? "open" : ""}><summary>${t("ownH")}</summary>${sealed ? `<div class="call"><b>${t("ownCode")}</b><p class="codeout">${esc(sealed.code)}</p><p>${t("ownKeep")}</p></div><ol><li><button data-me="vault">${t("ownDown")}</button></li><li>${t("ownUp")} <a href="${UPLOAD}" target="_blank" rel="noopener">${t("ownUpLink")}</a></li><li>${t("ownWait")}</li></ol>`
  : `<p>${t("ownSub")}</p><label class="fld">${t("ownKey")}<input type="password" class="keyin" id="ok" autocomplete="off" placeholder="sk-…"></label><p class="dim">${t("ownRepoSub")} <a href="https://github.com/new" target="_blank" rel="noopener">${t("ownNewRepo")}</a>, <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">${t("ownNewToken")}</a>.</p>
    <label class="fld">${t("ownRepo")}<input class="keyin" id="or" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ten-ban/cpp-progress"></label><label class="fld">${t("ownToken")}<input type="password" class="keyin" id="ot" autocomplete="off" placeholder="github_pat_…"></label>${rem}${t("keyRemember")}</label><div class="row"><button class="go" data-me="make">${t("ownMake")}</button></div><p class="bad" id="ownmsg" role="status"></p>`}</details>`;

// Nhật ký gọn gửi cho AI: chỉ những bài đã đụng tới
function rows(D, en) {
  return { totals: { lessonsRead: D.filter(d => d.read).length, lessons: D.length, daysStudiedInLast14: St.daysIn(14) },
    topics: D.filter(d => d.used).sort((a, b) => b.bad - a.bad).map(d => ({ topic: d.id, read: d.read, markedSolid: d.sure, questions: d.q.filter(q => q.v === 0 || q.g.length).map(q => ({ id: q.id, level: q.level, question: en[q.id], marked: q.v === 0 ? "review again" : q.v === 1 ? "solid" : undefined, scores: q.g.map(g => g.s), missing: q.g[0]?.m })),
      exercises: d.e.filter(e => setup(e.p)).map(e => ({ title: e["title.en"], level: e.level, passed: e.p.ok, submissions: e.p.n, hints: e.p.h, sawSolution: e.p.s, analysisScore: e.p.an?.r?.score })) })),
    interviews: P.hist.slice(0, 8).map(h => ({ level: h.level, kind: h.kind, score: h.avg, english: h.en })), askedTutor: P.asks.slice(0, 15).map(a => ({ topic: a.topic, question: a.q })) };
}
const down = (name, s) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([s], { type: "application/json" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const msg = (id, s) => { const e = $("#" + id); if (e) e.textContent = s; };
const A = {
  advise: async () => {
    if (!AI.ready()) return $(".keyin", root)?.focus();
    waiting = true; err = null; await draw();
    try {
      const [S, { groups }] = await Promise.all([C.brief(), C.index()]), D = digest(S, groups.flatMap(g => g.topics)), used = D.filter(d => d.q.some(q => q.v === 0 || q.g.length)).slice(0, 14);
      const en = Object.fromEntries((await Promise.all(used.map(d => C.lesson(d.id, "en")))).flatMap(l => l.questions.map(q => [q.id, q.q])));
      St.setPlan(await AI.advise(rows(D, en), D.map(d => d.id), lang()));
    } catch (e) { err = e; }
    waiting = false; if (root?.isConnected) draw();
  },
  open: async b => {
    const v = $(".codein", root).value.trim(); if (!v) return $(".codein", root).focus();
    const r = $(".rem", b.closest(".keybox")).checked; b.disabled = true; msg("lkmsg", t("lkOpening"));
    try {
      if (St.isCode(v)) await St.connect(v, r);
      else if (!await St.login(v, r)) { b.disabled = false; msg("lkmsg", ""); $("#lknew").innerHTML = `<div class="call row"><span>${t("pfNew")}</span><button data-me="create">${t("pfNewYes")}</button></div>`; return; }
      await draw(); $("#sync")?.scrollIntoView(); } catch (e) { b.disabled = false; msg("lkmsg", linkText(e)); }
  },
  create: async b => { try { await St.login($(".codein", root).value.trim(), $(".rem", b.closest(".keybox")).checked, true); await draw(); $("#sync")?.scrollIntoView(); } catch (e) { msg("lkmsg", linkText(e)); } },
  pfile: async () => down("progress.json", await St.fileText()),
  sync: async b => { b.disabled = true; msg("lkmsg", t("syncing")); await St.sync(); await draw(); $("#sync")?.scrollIntoView(); },
  out: () => { St.disconnect(false); draw(); },
  askwipe: b => { b.closest(".row").outerHTML = `<div class="call row"><span>${t(St.linked() || St.state.file === "same" ? "wipeSure" : "wipeSure2")}</span><button data-me="wipe">${t("wipeYes")}</button><button data-me="nowipe">${t("no")}</button></div>`; },
  wipe: async () => { if (St.linked()) await St.sync(); if (St.state.err) { await draw(); return msg("lkmsg", t("wipeFail")); } St.disconnect(true); draw(); }, nowipe: () => draw(),
  save: () => { down(`cpp-prep-${new Date().toISOString().slice(0, 10)}.json`, St.exportText()); msg("filemsg", t("fileSaved")); },
  load: () => $("#pfile").click(),
  make: async b => {
    const key = $("#ok").value.trim(), repo = $("#or").value.trim().replace(/^https:\/\/github\.com\//, "").replace(/(\.git)?\/*$/, ""), token = $("#ot").value.trim(), r = $(".rem", b.closest(".own")).checked;
    if (!key && !token) return msg("ownmsg", t("ownNone")); if (!!repo !== !!token) return msg("ownmsg", t("ownBoth"));
    b.disabled = true; msg("ownmsg", t("lkOpening"));
    try { if (token) await St.checkRepo(repo, token); const d = { key, repo, token }; sealed = await St.seal(d); await St.open(d, r); await draw(); $(".own").scrollIntoView(); } catch (e) { b.disabled = false; msg("ownmsg", linkText(e)); }
  },
  vault: () => down("vault.json", sealed.file),
};
document.addEventListener("click", e => { const b = e.target.closest("[data-me]"); if (b && root?.isConnected) A[b.dataset.me](b); });
document.addEventListener("change", async e => {
  if (e.target.id !== "pfile" || !e.target.files[0]) return;
  try { St.importText(await e.target.files[0].text()); await draw(); msg("filemsg", t("fileOk")); } catch { msg("filemsg", t("fileBad")); }
});
document.addEventListener("ai-ready", () => { err = null; if (root?.isConnected) draw(); });
St.onChange(changed => { if (!root?.isConnected) return; const l = $("#syncline"); if (l) l.textContent = syncLine(); if ((changed || St.hasPass()) && !$("input:focus", root) && !waiting) draw(); });
