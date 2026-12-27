// Luyện code: danh sách bài tập có bộ lọc, và trang làm từng bài với trình soạn thảo và máy chấm
import { esc, md, mdInline, cpp, fold } from "../util.js";
import { t, pick, lang, KIND } from "../i18n.js";
import { $, $$, index, brief, exercises, url } from "../core.js";
import { icon } from "../icons.js";
import { chips, findBox, sub, topicOptions, meter } from "../ui.js";
import { editor } from "../editor.js";
import { runHtml, submitHtml, busy } from "../blocks.js";
import * as J from "../judge/judge.js";
import * as M from "../interview.js";
import * as AI from "../ai.js";
import * as St from "../store.js";
import * as Tutor from "../tutor.js";
import { failHtml, keyPanel, analysisHtml } from "../aiui.js";

const { P } = St;
const stOf = id => { const x = P.ex[id]; return x?.ok ? "done" : x && (x.n || x.s || x.h) ? "doing" : "new"; };
const ST = { done: "done", doing: "exTried", new: "todo" };
export const exRow = (e, name) => { const s = stOf(e.id), r = P.ex[e.id]?.an?.r; return `<li data-t="${e.topic}"><a href="${url("code", e.topic, e.id)}"><i class="qs ${s === "done" ? "sure" : s === "doing" ? "weak" : "new"}">${s === "done" ? icon("check", 14) : s === "doing" ? "…" : ""}</i><span class="nm">${esc(e["title." + lang()])}<small>${name ? esc(name) : `${e.level}. ${pick(KIND[e.level])}`}</small></span><span class="st ${s}">${t(ST[s])}${r ? `<small>${t("anShort")} ${+r.score}/10</small>` : ""}</span></a></li>`; };

/* ── Danh sách ── */
const F = { q: "", level: "", topic: "", st: "" };
let E = [], name = {};
const load = async () => { const [S, { groups }] = await Promise.all([brief(), index()]); name = Object.fromEntries(groups.flatMap(g => g.topics.map(x => [x.id, x[lang()]]))); E = groups.flatMap(g => g.topics).filter(x => S[x.id]).flatMap(x => S[x.id].e); return { S, groups }; };
async function list(topic) {
  const { S, groups } = await load(); if (topic && S[topic]) Object.assign(F, { q: "", level: "", st: "", topic });
  const ok = E.filter(e => P.ex[e.id]?.ok).length;
  return `${sub("code", "code")}<h1>${t("practice")}</h1><p class="lead">${t("practiceSub")}</p>
  <p class="prog">${meter(ok, E.length)}<span>${ok}/${E.length} ${t("stEx")}</span></p>
  <div class="filters">${findBox(F.q, t("exFind"))}<label class="pick"><span>${t("filterTopic")}</span><select id="pickt" data-f="topic">${topicOptions(groups, S, F.topic, lang())}</select></label><div id="fl"></div></div><div id="list"></div>`;
}
function draw() {
  const w = fold(F.q).trim().split(/\s+/), hit = skip => E.filter(e => (skip === "level" || !F.level || e.level === +F.level) && (!F.topic || e.topic === F.topic) && (skip === "st" || !F.st || stOf(e.id) === F.st) && w.every(x => fold(e["title.vi"] + " " + e["title.en"] + " " + name[e.topic]).includes(x)));
  const L = hit("level"), T = hit("st"), H = hit();
  $("#fl").innerHTML = chips("level", F.level, [["", t("allKind"), L.length], ...[1, 2, 3, 4, 5].map(l => [l, `${l}. ${pick(KIND[l])}`, L.filter(e => e.level === l).length])], t("kindLabel")) + chips("st", F.st, [["", t("allSt"), T.length], ...["new", "doing", "done"].map(s => [s, t(ST[s]), T.filter(e => stOf(e.id) === s).length])], t("stLabel"));
  $("#list").innerHTML = [1, 2, 3, 4, 5].map(l => { const x = H.filter(e => e.level === l); return x.length ? `<section class="lvs"><h2>${l}. ${pick(KIND[l])}<small>${x.filter(e => P.ex[e.id]?.ok).length}/${x.length}</small></h2><p class="dim">${t("kd" + l)}</p><ul class="exs">${x.map(e => exRow(e, name[e.topic])).join("")}</ul></section>` : ""; }).join("") || `<p class="empty">${t("exNone")}</p>`;
}
function mountList() {
  draw(); const box = $("#app");
  box.oninput = e => { const k = e.target.dataset.f; if (k) { F[k] = e.target.value; draw(); } };
  box.onclick = e => { const b = e.target.closest("button[data-f]"); if (b) { F[b.dataset.f] = b.dataset.v; draw(); $(`[data-f="${b.dataset.f}"][data-v="${b.dataset.v}"]`)?.focus(); } };
}

/* ── Trang làm bài ── */
let ed = null, exam = false, timer = 0, cur = null;
// Phân tích thuật toán: ý tưởng, lý do, độ phức tạp, viết trước khi code
const AN = [["idea", 3], ["why", 3], ["time", 2], ["space", 2]];
const analysisForm = e => { const a = P.ex[e.id]?.an || {}; return `<details class="an" id="an" open><summary>${t("anH")}</summary><p class="dim">${t("anSub")}</p>${AN.map(([k, n]) => `<label class="fld">${t("an_" + k)}<textarea rows="${n}" data-an="${k}" placeholder="${t("an_" + k + "_ph")}">${esc(a[k] || "")}</textarea></label>`).join("")}<div class="row"><button data-act="an">${t("anBtn")}</button></div><div id="anout" aria-live="polite">${a.r ? analysisHtml(a.r) : ""}</div></details>`; };
const near = e => { const i = E.findIndex(x => x.id === e.id); return [E[i - 1], E[i + 1]]; };
async function work(topic, id) {
  const e = (await exercises(topic)).find(e => e.id === id), L = lang(); await load(); cur = null;
  if (!e) return `<h1>${t("notFound")}</h1><p><a href="${url("code")}">${t("practice")}</a></p>`;
  const hints = (e["hints." + L] || "").split("\n").map(h => h.replace(/^-\s*/, "")).filter(Boolean), pre = e.level === 1, [a, b] = near(e); cur = { e, hints };
  const go = (x, k, ic) => x ? `<a class="btn bare" href="${url("code", x.topic, x.id)}" aria-label="${t(k)}: ${esc(x["title." + L])}" title="${esc(x["title." + L])}">${icon(ic, 18)}</a>` : "";
  return `<div class="work ${exam ? "exam" : ""}" data-tab="problem"><div class="wk-top"><nav class="crumb" aria-label="${t("crumb")}"><a href="${url("code")}">${t("practice")}</a><a href="${url("l", topic)}">${esc(name[topic])}</a></nav><span class="wk-nav">${go(a, "prev", "left")}${go(b, "next", "right")}</span></div>
    <div class="tabs" role="tablist">${["problem", "code", "result"].map(k => `<button role="tab" data-act="tab" data-tab="${k}">${t(k)}</button>`).join("")}</div>
    <section class="p-problem"><h1>${esc(e["title." + L])}</h1><p class="meta">${e.level}. ${pick(KIND[e.level])}${e.time ? `<span>${e.time} ${t("min")}</span>` : ""}<span class="st ${stOf(e.id)}">${t(ST[stOf(e.id)])}</span></p>${md(e["desc." + L])}
      ${exam ? `<p class="call">${t("examNote")}</p>` : ""}
      ${e.level > 3 ? analysisForm(e) : ""}
      ${exam ? "" : `<div id="hints"></div><div class="row">${hints.length ? `<button data-act="hint">${t("showHint")} (${hints.length})</button>` : ""}<button data-act="solve">${t("solution")}</button></div><div id="solution"></div>`}</section>
    <section class="p-code">${pre ? `<div class="code"><div class="tools"><b class="tag">C++</b></div><div class="src"><pre><code>${cpp(e.code)}</code></pre></div></div><label class="fld">${t("yourGuess")}<textarea id="guess" rows="6" spellcheck="false" autocapitalize="off"></textarea></label><div class="row"><button class="go" data-act="guess">${t("check")}</button></div>`
      : `<div id="ed"></div><div class="row acts"><button class="go" data-act="submit">${t("submit")}</button>${exam ? "" : `<button data-act="try">${icon("play", 17)}${t("tryRun")}</button>`}<button data-act="reset">${t("reset")}</button><button data-act="exam" aria-pressed="${exam}">${t(exam ? "examOff" : "exam")}</button><strong id="clock"></strong></div><div id="sure"></div>${exam ? "" : `<div class="row ai-row"><span class="dim small">AI</span><button data-act="ai" data-v="hint">${t("aiHint")}</button><button data-act="ai">${t("aiCode")}</button><button data-ask="ex">${t("askAi")}</button></div>`}
      ${exam || !/cin|scanf|getline/.test(e.starter) ? "" : `<label class="fld">${t("stdin")}<textarea id="stdin" rows="2" spellcheck="false">${esc(e.stdin || "")}</textarea></label>`}<p class="dim small">${t("sent")}</p>`}</section>
    <section class="p-result"><div id="res" role="status"><p class="empty">${t(pre ? "resGuess" : "resEmpty")}</p></div><div id="aibox"></div></section></div>`;
}
function mountWork() {
  if (!cur) return; const { e, hints } = cur;
  let shown = 0, last = "";
  const res = $("#res"), W = $(".work"), tab = k => { W.dataset.tab = k; $$("[role=tab]", W).forEach(b => b.setAttribute("aria-selected", b.dataset.tab === k)); };
  tab("problem");
  const store = (v, count) => St.setEx(e.id, v, count), mine = () => P.ex[e.id] || {};
  const an = () => mine().an, spoke = () => AN.some(([k]) => an()?.[k]?.trim());
  const nextUp = () => { const b = near(e)[1]; return b ? `<p class="row"><a class="btn go" href="${url("code", b.topic, b.id)}">${t("exNext")}: ${esc(b["title." + lang()])}${icon("right", 17)}</a></p>` : ""; };
  $("#an")?.addEventListener("input", ev => { const k = ev.target.dataset.an; if (k) store({ an: { ...an(), [k]: ev.target.value, t: Date.now() } }); });
  Tutor.provide("ex", () => { const a = an(), done = mine().ok || mine().s; return { id: "ex:" + e.id, topic: e.topic, title: e["title." + lang()], quick: done ? ["qkBetter", "qkCx", "qkFollow"] : ["qkStart", "qkBug", "qkCx"],
    rule: done ? "The learner has solved this exercise or seen the solution, so you may discuss it fully." : "The learner has not solved this exercise yet. Guide them step by step: never write the full solution or name the whole algorithm at once, even if asked; short snippets about syntax are fine.",
    text: `Exercise: ${e["title.en"]} (level ${e.level} of 5)\n${e["desc.en"]}\n\nReference solution, for you only${done ? "" : ", never reveal it"}:\n${e.solution || e.expected}\n${e["explain.en"] || ""}\n\nThe learner's code now:\n${ed ? ed.value : e.code}\n\nLast test result: ${last || "not submitted yet"}\n${a ? `Their analysis: idea: ${a.idea || "-"}; why: ${a.why || "-"}; time: ${a.time || "-"}; space: ${a.space || "-"}` : ""}` }; });
  if ($("#ed")) ed = editor($("#ed"), { value: P.ex[e.id]?.src ?? e.starter, plain: exam, label: t("code"), onInput: v => store({ src: v }), onRun: () => $(exam ? "[data-act=submit]" : "[data-act=try]").click() });
  if (exam) { const t0 = Date.now(); timer = setInterval(() => { const c = $("#clock"); if (!c) return clearInterval(timer); const s = (Date.now() - t0) / 1000 | 0; c.textContent = `${s / 60 | 0}:${String(s % 60).padStart(2, "0")}`; }, 500); }
  const btns = () => $$("[data-act=submit],[data-act=try]"), blanks = () => { if (!/____/.test(ed.value)) return false; res.innerHTML = `<div class="fail-box">${t("blanks")}</div>`; tab("result"); return true; };
  const A = {
    tab: b => tab(b.dataset.tab),
    exam: () => { exam = !exam; dispatchEvent(new HashChangeEvent("hashchange")); },
    an: async b => {
      const out = $("#anout");
      if (!spoke()) { out.innerHTML = `<p class="fail-box">${t("anEmpty")}</p>`; return $("[data-an=idea]").focus(); }
      if (!AI.ready()) return out.innerHTML = `<div class="call"><b>${t("aiNeed")}</b></div>${keyPanel()}`;
      b.disabled = true; out.innerHTML = `<p class="dim wait">${t("mkGrading")}</p>`;
      try { const r = await AI.analysis(e, an(), ed?.value || "", !!mine().ok, lang()); store({ an: { ...an(), r, t: Date.now() } }, true); out.innerHTML = analysisHtml(r); }
      catch (x) { out.innerHTML = failHtml(x); }
      b.disabled = false;
    },
    toan: () => { tab("problem"); $("#an").open = true; $("#an").scrollIntoView(); $("[data-an=idea]").focus({ preventScroll: true }); },
    hint: b => { store({ h: Math.max(mine().h || 0, shown + 1) }); $("#hints").insertAdjacentHTML("beforeend", `<aside class="call"><b>${t("hint")} ${shown + 1}</b><p>${mdInline(hints[shown++])}</p></aside>`); b.textContent = `${t("showHint")} (${hints.length - shown})`; if (shown >= hints.length) b.remove(); },
    solve: b => { store({ s: true }); b.remove(); $("#solution").innerHTML = `<h2>${t("solutionH")}</h2>${e.solution ? `<div class="code"><div class="tools"><b class="tag">C++</b></div><div class="src"><pre tabindex="0"><code>${cpp(e.solution)}</code></pre></div></div>` : `<div class="out"><span>${t("expected")}</span><pre>${esc(e.expected)}</pre></div>`}${md(e["explain." + lang()] || "")}`; },
    reset: () => { $("#sure").innerHTML = `<div class="call row"><span>${t("resetSure")}</span><button data-act="wipe">${t("yes")}</button><button data-act="nowipe">${t("no")}</button></div>`; },
    wipe: () => { ed.value = e.starter; $("#sure").innerHTML = ""; }, nowipe: () => $("#sure").innerHTML = "",
    goto: b => { tab("code"); ed?.goto(+b.dataset.line); },
    guess: () => {
      const n = s => s.replace(/\r/g, "").split("\n").map(x => x.trimEnd()).join("\n").trim().split("\n"), a = n($("#guess").value), w = n(e.expected), i = w.findIndex((x, k) => x !== a[k]), d = i >= 0 ? i : a.length > w.length ? w.length : -1;
      store({ n: (mine().n || 0) + 1, ...(d < 0 ? { ok: true } : {}) }, true);
      res.innerHTML = d < 0 ? `<div class="ok-box"><b>${t("guessOk")}</b>${md(e["explain." + lang()] || "")}</div>${nextUp()}` : `<div class="fail-box"><b>${t("guessNo")}</b><p>${t("line")} ${d + 1}</p><dl><dt>${t("you")}</dt><dd><code>${esc(a[d] ?? t("emptyLine"))}</code></dd></dl></div>`;
      tab("result");
    },
    try: () => {
      if (blanks()) return; tab("result"); $("#aibox").innerHTML = ""; const code = ed.value;
      busy(btns(), res, t("running"), code, async () => { const r = await J.run(code, { stdin: $("#stdin")?.value || "", asan: e.flags !== "noasan" }); if (r.build) ed.mark(r.errors.map(x => x.line)); return runHtml(r); });
    },
    submit: () => {
      if (blanks()) return; tab("result"); $("#aibox").innerHTML = ""; const code = ed.value;
      busy(btns(), res, t("grading"), code, async () => {
        const r = await submitHtml(e, code, ed); last = r.build ? "does not compile" : `${r.ok}/${r.all} tests pass`;
        store({ n: (mine().n || 0) + 1, ...(r.full ? { ok: true } : {}) }, true);
        return r.html + (r.full && e.level > 3 && !(an()?.time?.trim() && an()?.why?.trim()) ? `<div class="call row"><span>${t("anNudge")}</span><button data-act="toan">${t("anGo")}</button></div>` : "") + (r.full ? nextUp() : "");
      });
    },
    ai: b => { tab("result"); if (b.dataset.v === "hint") store({ h: Math.max(1, mine().h || 0) }); M.codeHelp(e, ed.value, last, $("#aibox"), b.dataset.v === "hint", spoke() ? an() : null); },
  };
  W.addEventListener("click", ev => { const b = ev.target.closest("[data-act]"); if (b && A[b.dataset.act]) { ev.stopPropagation(); A[b.dataset.act](b); } });
}

export const page = (topic, id) => id ? work(topic, id) : list(topic);
export const mount = (topic, id) => id ? mountWork() : mountList();
export const leave = () => { clearInterval(timer); ed = null; const box = $("#app"); box.oninput = box.onclick = null; };
// Tab khác vừa lưu: vẽ lại danh sách, hoặc bài này nếu code ở đây đã cũ
export const redraw = (topic, id) => { if (!id) return $("#fl") && draw(); const src = P.ex[id]?.src; return !ed || (src !== undefined && ed.value !== src); };
