import { esc, md, mdInline, cpp, load, save, onFence, parseLesson, parseExercises } from "./util.js";
import { t, pick, lang, setLang, LEVEL, KIND, explain } from "./i18n.js";
import { editor } from "./editor.js";
import * as J from "./judge/judge.js";
import * as M from "./interview.js";
import * as AI from "./ai.js";
import * as St from "./store.js";
import * as Me from "./progress.js";
import * as Own from "./setup.js";
import * as Tutor from "./tutor.js";
import { safeIn, failHtml, keyPanel, reviewHtml, analysisHtml } from "./aiui.js";

const app = document.getElementById("app"), top = document.getElementById("top");
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const { P } = St;
const cache = {};
const get = (url, as = "text") => cache[url] ??= fetch(url).then(r => { if (!r.ok) throw new Error(url + " " + r.status); return r[as](); }).catch(e => { delete cache[url]; throw e; });
const index = () => get("content/topics.json", "json"), brief = () => get("content/index.json", "json");
const all = async () => (await index()).groups.flatMap(g => g.topics.map(x => ({ ...x, color: g.color })));
const lesson = (id, l = lang()) => get(`content/${l}/${id}.md`).then(parseLesson);
const exercises = id => get(`exercises/${id}.txt`).then(s => parseExercises(s, id));
M.init({ index, brief, lesson, exercises, P, submitHtml, url: (...p) => url(...p), lvl: l => lvl(l), busy: (...a) => busy(...a) });
Me.init({ index, brief, lesson, url: (...p) => url(...p) });
const url = (...p) => "#/" + [lang(), ...p].join("/");

/* ── Khối đặc biệt trong bài học ── */
const blocks = [];
onFence((info, body) => {
  const f = info.split(/\s+/), k = f[0];
  if (k === "diagram") return `<figure class="dia" data-src="${esc(f[1])}" data-caps="${esc(body)}"></figure>`;
  if (k === "output") return `<div class="out"><span>${t("expected")}</span><pre>${esc(body)}</pre></div>`;
  if (k === "map") return `<ol class="cmap">${body.split("\n").filter(Boolean).map((l, i) => { const [a, b] = l.split(" :: "); return `<li><button data-act="jump" data-to="s${i + 1}"><span class="no">${i + 1}</span><b>${mdInline(a)}</b><span>${mdInline(b)}</span></button></li>`; }).join("")}</ol>`;
  if (k !== "cpp") return null;
  const bad = f.includes("bad"), good = f.includes("good"), n = blocks.push({ code: body, asan: f.includes("asan") }) - 1;
  const tools = (f.includes("run") ? `<button data-act="run" data-n="${n}">${t("run")}</button><button data-act="edit" data-n="${n}">${t("edit")}</button>` : "") + (f.includes("asm") ? `<button data-act="asm" data-n="${n}">${t("asm")}</button>` : "") + (f.includes("run") || f.includes("asm") ? `<button data-ask="code">${t("askAi")}</button>` : "");
  return `<div class="code ${bad ? "bad" : good ? "good" : ""}" id="b${n}">${bad || good ? `<b class="tag">${t(bad ? "wrongCode" : "goodCode")}</b>` : ""}<div class="src"><pre tabindex="0"><code>${cpp(body)}</code></pre></div>${tools ? `<div class="tools">${tools}</div><div class="live" role="status"></div>` : ""}</div>`;
});
async function diagrams(root) {
  await Promise.all($$(".dia", root).map(async f => {
    const svg = new DOMParser().parseFromString(await get(`diagrams/${f.dataset.src}.svg`), "image/svg+xml").documentElement;
    if (lang() === "en") svg.querySelectorAll("[data-en]").forEach(e => e.textContent = e.dataset.en);
    const caps = f.dataset.caps.split("\n").filter(Boolean).map(c => c.replace(/^\d+\.\s*/, "")), steps = caps.length;
    svg.setAttribute("role", "img"); svg.setAttribute("aria-label", caps.join(" "));
    f.innerHTML = `<div class="pic"></div><figcaption><p aria-live="polite"></p>${steps > 1 ? `<div class="steps"><button data-d="-1">${t("prev")}</button><span></span><button data-d="1" class="go">${t("next")}</button></div>` : ""}</figcaption>`;
    $(".pic", f).append(document.importNode(svg, true));
    let s = 1;
    const show = () => {
      $$("[data-from],[data-to]", f).forEach(e => e.classList.toggle("off", s < +(e.dataset.from || 1) || s > +(e.dataset.to || 99)));
      $("figcaption p", f).innerHTML = mdInline(caps[s - 1]);
      if (steps > 1) { $(".steps span", f).textContent = `${t("step")} ${s}/${steps}`; $("[data-d='-1']", f).disabled = s === 1; $("[data-d='1']", f).disabled = s === steps; }
    };
    f.addEventListener("click", e => { const d = +e.target.dataset?.d; if (d) { s = Math.min(steps, Math.max(1, s + d)); show(); } });
    show();
  }));
}

/* ── Hiển thị kết quả chạy ── */
const errorsHtml = r => `<div class="fail-box"><b>${t("compileErr")}</b>${r.errors.length ? `<ul class="errs">${r.errors.slice(0, 6).map(e => `<li>${e.line && e.file !== "tests" ? `<button class="ln" data-act="goto" data-line="${e.line}">${t("line")} ${e.line}</button>` : ""}<code>${esc(e.msg)}</code>${explain(e.msg) ? `<p>${esc(explain(e.msg))}</p>` : ""}</li>`).join("")}</ul>` : `<pre>${esc((r.log || "").slice(0, 1500))}</pre>`}</div>`;
const warnHtml = r => { const w = (r.warnings || []).filter(w => w.file === "solution.cpp"); return w.length ? `<details class="warns"><summary>${t("warn")} (${w.length})</summary><ul class="errs">${w.slice(0, 8).map(e => `<li><button class="ln" data-act="goto" data-line="${e.line}">${t("line")} ${e.line}</button><code>${esc(e.msg)}</code></li>`).join("")}</ul></details>` : ""; };
const endHtml = e => !e ? "" : `<p class="why"><b>${e.kind === "exit" ? `${t("stopped")} ${esc(e.detail)}` : t(e.kind)}</b>${e.kind !== "exit" && e.detail ? ` <code>${esc(e.detail)}</code>` : ""}${e.at ? ` <button class="ln" data-act="goto" data-line="${e.at}">${t("line")} ${e.at}</button>` : ""}${e.note ? `<br><code>${esc(e.note)}</code>` : ""}</p>`;
const runHtml = r => r.build ? errorsHtml(r) : `<div class="out real"><span>${t("actual")}</span>${r.out ? `<pre>${esc(r.out)}</pre>` : `<p>${t("noout")}</p>`}</div>${endHtml(r.end)}${!r.end && r.err ? `<pre>${esc(r.err.slice(0, 1500))}</pre>` : ""}${warnHtml(r)}`;
const netHtml = code => `<div class="fail-box"><p>${t("netErr")}</p><p><a href="${J.link(code)}" target="_blank" rel="noopener">${t("openCE")}</a></p></div>`;
async function busy(btns, out, label, code, job) {
  btns.forEach(b => b.disabled = true); out.innerHTML = `<p class="dim">${label}</p>`;
  try { out.innerHTML = await job(); } catch (e) { console.warn(e); out.innerHTML = netHtml(code); }
  btns.forEach(b => b.disabled = false);
}

/* ── Các trang ── */
let ed = null, timer = 0, token = 0;
const lvl = l => `<span class="lvl ${l}">${LEVEL[l]}</span>`;
async function home() {
  const [{ groups }, S, list] = await Promise.all([index(), brief(), all()]), last = list.find(x => x.id === P.last) || list.find(x => x.ready), me = await Me.overview();
  let n = 0;
  return `<section class="hero"><h1>${t("h1")}</h1><p>${t("sub")}</p><div class="row"><a class="btn go" href="${url("l", last.id)}">${t(P.last ? "cont" : "begin")}: ${esc(last[lang()])}</a><a class="btn" href="${url("code")}">${t("practice")}</a><a class="btn" href="${url("mock")}">${t("mock")}</a></div></section>
  <section id="me">${me}</section>
  <label class="find"><input type="search" id="find" placeholder="${t("search")}" aria-label="${t("search")}"></label>
  <div class="map">${groups.map(g => { const st = Object.fromEntries(g.topics.filter(x => x.ready && S[x.id]).map(x => [x.id, Me.status(x.id, S[x.id])])); return `<section class="seg ${g.color}"><h2>${esc(g[lang()])}<span>${Object.values(st).filter(x => x.k === "done").length}/${g.topics.length} ${t("ovLessons")}</span></h2><ul>${g.topics.map(x => { const s = st[x.id], addr = "0x" + (++n).toString(16).padStart(2, "0").toUpperCase();
    const inner = `<span class="addr">${addr}</span><span class="nm">${esc(x[lang()])}</span><span class="st">${s ? s.html : t("soon")}</span>`;
    return `<li data-k="${esc((x.vi + " " + x.en + " " + (x.tags || "")).toLowerCase())}">${s ? `<a href="${url("l", x.id)}">${inner}</a>` : `<div class="soon">${inner}</div>`}</li>`; }).join("")}</ul></section>`; }).join("")}</div><p id="none" class="dim" hidden>${t("none")}</p>`;
}
const qHtml = (q, o) => `<details class="q" id="q-${q.id}"><summary><span>${mdInline(q.q)}</span>${lvl(q.level)}</summary><div class="qa">
  <div class="try" data-id="${q.id}">${tryBtn(q.id)}</div>
  <div class="short"><b>${t("q30")}</b>${md(q.short)}</div>
  <div class="other" hidden lang="${lang() === "vi" ? "en" : "vi"}"><b>${mdInline(o.q)}</b>${md(o.short)}</div>
  <h4>${t("detail")}</h4>${md(q.detail)}
  ${q.follow.map(([a, b]) => `<h4>${t("follow")}</h4><p><strong>${mdInline(a)}</strong></p>${md(b)}`).join("")}
  ${q.trap ? `<aside class="call warn"><b>${t("trap")}</b>${md(q.trap)}</aside>` : ""}
  <div class="row mark" data-id="${q.id}">${marks(q.id)}</div></div></details>`;
const tryBtn = id => `<div class="row"><button data-act="tryq">${t("tryQ")}</button>${P.g[id]?.length ? `<span class="dim small">${t("tryLast")} ${P.g[id].slice(0, 5).map(g => g.s).reverse().join(" → ")}/10</span>` : ""}</div>`;
const marks = id => [["markSure", 1], ["markWeak", 0]].map(([k, v]) => `<button data-act="mark" data-id="${id}" data-v="${v}" aria-pressed="${P.q[id] === v}">${t(k)}</button>`).join("") + `<button data-ask="q">${t("askAi")}</button>`;
const exRow = (e, sub) => `<li data-t="${e.topic}"><a href="${url("code", e.topic, e.id)}"><span class="lv">${e.level}</span><span class="nm">${esc(e["title." + lang()])}<small>${typeof sub === "string" ? esc(sub) : pick(KIND[e.level])}</small></span><span class="st ${P.ex[e.id]?.ok ? "ok" : ""}">${t(P.ex[e.id]?.ok ? "done" : "todo")}${P.ex[e.id]?.an?.r ? `<small>${t("anShort")} ${+P.ex[e.id].an.r.score}/10</small>` : ""}</span></a></li>`;
let here = null;
// Mỗi mục trong bài có nút hỏi AI về đúng mục đó
const headAsk = () => $$("article section > h2, article section > h3").forEach(h => { if (h.parentElement.id !== "ex") h.insertAdjacentHTML("beforeend", ` <button class="ha" data-ask="head">${t("askAi")}</button>`); });
const readBtn = id => `<button data-act="read" data-id="${id}" class="${P.read[id]?.v ? "" : "go"}" aria-pressed="${!!P.read[id]?.v}">${t(P.read[id]?.v ? "readOn" : "readOff")}</button>`;
async function lessonPage(id) {
  const list = await all(), me = list.find(x => x.id === id && x.ready);
  if (!me) return `<p>${t("notFound")}</p>`;
  const [L, O, E] = await Promise.all([lesson(id), lesson(id, lang() === "vi" ? "en" : "vi"), exercises(id)]), ready = list.filter(x => x.ready), i = ready.findIndex(x => x.id === id);
  St.setLast(id); blocks.length = 0; here = { id, L }; after = () => { headAsk(); timer = setTimeout(St.start, 15000, id); };
  const heads = L.parts.map((p, k) => [`s${k}`, p.head]).concat([["ex", t("tryCode")]]);
  const toc = `<ol>${heads.map(([a, h]) => `<li><button data-act="jump" data-to="${a}">${esc(h)}</button></li>`).join("")}</ol>`;
  return `<div class="lesson ${me.color}"><nav class="toc"><b>${t("toc")}</b>${toc}</nav><article>
    <p><a href="${url()}">${t("back")}</a></p><h1>${esc(L.title)}</h1><p class="hook">${mdInline(L.hook)}</p>
    <details class="toc-m"><summary>${t("toc")}</summary>${toc}</details>
    ${L.parts.map((p, k) => `<section id="s${k}" class="${p.kind || ""}"><h2>${p.kind === "one" ? p.head.replace(/^(\d+)\. (.*)$/, (_, n, h) => `<span class="no">${n}</span> ${esc(h)}`) : esc(p.head)}</h2>${md(p.body)}${p.quiz ? `<div class="row qtools"><button data-act="dual" aria-pressed="false">${t("dual")}</button><button data-act="open">${t("openAll")}</button></div>${L.questions.map(q => qHtml(q, O.questions.find(o => o.id === q.id) || q)).join("")}` : ""}</section>`).join("")}
    <div class="row" id="read">${readBtn(id)}</div>
    <section id="ex"><h2>${t("tryCode")}</h2><ul class="exs">${E.map(exRow).join("")}</ul></section>
    <nav class="pn">${i > 0 ? `<a href="${url("l", ready[i - 1].id)}">${t("prev")}: ${esc(ready[i - 1][lang()])}</a>` : "<span></span>"}${ready[i + 1] ? `<a href="${url("l", ready[i + 1].id)}">${t("next")}: ${esc(ready[i + 1][lang()])}</a>` : ""}</nav></article></div>`;
}
async function practice() {
  const [S, { groups }] = await Promise.all([brief(), index()]), E = Object.values(S).flatMap(s => s.e), name = Object.fromEntries(groups.flatMap(g => g.topics.map(x => [x.id, x[lang()]])));
  return `<h1>${t("practice")}</h1><p class="lead">${t("practiceSub")}</p><label class="fld pickt">${t("filterTopic")}<select id="pickt"><option value="">${t("allTopics")}</option>${groups.map(g => { const o = g.topics.filter(x => S[x.id]); return o.length ? `<optgroup label="${esc(g[lang()])}">${o.map(x => `<option value="${x.id}">${esc(x[lang()])}</option>`).join("")}</optgroup>` : ""; }).join("")}</select></label>${[1, 2, 3, 4, 5].map(l => { const x = E.filter(e => e.level === l); return x.length ? `<section class="lvs"><h2>${l}. ${pick(KIND[l])}</h2><ul class="exs">${x.map(e => exRow(e, name[e.topic])).join("")}</ul></section>` : ""; }).join("")}`;
}
let exam = false;
async function exercisePage(topic, id) {
  const e = (await exercises(topic)).find(e => e.id === id), L = lang();
  if (!e) return `<p>${t("notFound")}</p>`;
  const hints = (e["hints." + L] || "").split("\n").map(h => h.replace(/^-\s*/, "")).filter(Boolean), pre = e.level === 1;
  after = () => mount(e, hints);
  return `<div class="work ${exam ? "exam" : ""}" data-tab="problem"><div class="tabs" role="tablist">${["problem", "code", "result"].map(k => `<button role="tab" data-act="tab" data-tab="${k}">${t(k)}</button>`).join("")}</div>
    <section class="p-problem"><p><a href="${url("l", topic)}">${t("back")}</a></p><h1>${esc(e["title." + L])}</h1><p class="dim">${e.level}. ${pick(KIND[e.level])}${e.time ? `, ${e.time} ${t("min")}` : ""}</p>${md(e["desc." + L])}
      ${pre ? "" : `<div class="row"><button data-act="exam">${t(exam ? "examOff" : "exam")}</button><strong id="clock"></strong></div>${exam ? `<p class="dim">${t("examNote")}</p>` : ""}`}
      ${e.level > 3 ? analysisForm(e) : ""}
      ${exam ? "" : `<div id="hints"></div><div class="row">${hints.length ? `<button data-act="hint">${t("showHint")} (${hints.length})</button>` : ""}<button data-act="solve">${t("solution")}</button></div><div id="solution"></div>`}</section>
    <section class="p-code">${pre ? `<div class="code"><div class="src"><pre><code>${cpp(e.code)}</code></pre></div></div><label class="fld">${t("yourGuess")}<textarea id="guess" rows="6" spellcheck="false" autocapitalize="off"></textarea></label><div class="row"><button class="go" data-act="guess">${t("check")}</button></div>`
      : `<div id="ed"></div><div class="row bar"><button class="go" data-act="submit">${t("submit")}</button>${exam ? "" : `<button data-act="try">${t("tryRun")}</button>`}<button data-act="reset">${t("reset")}</button></div><div id="sure"></div>${exam ? "" : `<div class="row"><button data-act="ai" data-v="hint">${t("aiHint")}</button><button data-act="ai">${t("aiCode")}</button><button data-ask="ex">${t("askAi")}</button></div>`}
      ${exam || !/cin|scanf|getline/.test(e.starter) ? "" : `<label class="fld">${t("stdin")}<textarea id="stdin" rows="2" spellcheck="false">${esc(e.stdin || "")}</textarea></label>`}<p class="dim small">${t("sent")}</p>`}</section>
    <section class="p-result"><div id="res" role="status"></div><div id="aibox"></div></section></div>`;
}
let after = null;
/* Phân tích thuật toán: ý tưởng, lý do, độ phức tạp, viết trước khi code */
const AN = [["idea", 3], ["why", 3], ["time", 2], ["space", 2]];
const analysisForm = e => { const a = P.ex[e.id]?.an || {}; return `<section class="an" id="an"><h2>${t("anH")}</h2><p class="dim">${t("anSub")}</p>${AN.map(([k, n]) => `<label class="fld">${t("an_" + k)}<textarea rows="${n}" data-an="${k}" placeholder="${t("an_" + k + "_ph")}">${esc(a[k] || "")}</textarea></label>`).join("")}<div class="row"><button class="go" data-act="an">${t("anBtn")}</button></div><div id="anout" aria-live="polite">${a.r ? analysisHtml(a.r) : ""}</div></section>`; };
async function submitHtml(e, code, ed) {
  const r = await J.submit(e, code);
  if (r.build) { ed.mark(r.errors.filter(x => x.file !== "tests").map(x => x.line)); return { build: true, html: errorsHtml(r) }; }
  const ok = r.tests.filter(x => x.ok).length, all = r.tests.length, full = ok === all && ok > 0;
  return { ok, all, full, html: `<div class="${full ? "ok-box" : "fail-box"}"><b>${full ? t("allPass") : `${ok}/${all} ${t("passed")}`}</b></div><ul class="tests">${r.tests.map(x => { const nm = x.name.split("|")[lang() === "en" ? 1 : 0] || x.name;
    return `<li class="${x.ok ? "ok" : "no"}"><span>${esc(nm)}${x.hidden ? `<small>${t("hiddenT")}</small>` : ""}</span>${x.ok ? "" : endHtml(x.end) + (x.hidden ? "" : x.fails.slice(0, 3).map(f => `<dl><dt>${t("calls")}</dt><dd><code>${esc(f.expr)}</code></dd><dt>${t("got")}</dt><dd><code>${esc(f.got)}</code></dd><dt>${t("want")}</dt><dd><code>${esc(f.want)}</code></dd></dl>`).join(""))}</li>`; }).join("")}</ul>${warnHtml(r)}` };
}
function mount(e, hints) {
  let shown = 0, last = "";
  const res = $("#res"), W = $(".work"), tab = k => { W.dataset.tab = k; $$("[role=tab]", W).forEach(b => b.setAttribute("aria-selected", b.dataset.tab === k)); };
  tab("problem");
  const store = (v, count) => St.setEx(e.id, v, count), mine = () => P.ex[e.id] || {};
  const an = () => mine().an, spoke = () => AN.some(([k]) => an()?.[k]?.trim());
  $("#an")?.addEventListener("input", ev => { const k = ev.target.dataset.an; if (k) store({ an: { ...an(), [k]: ev.target.value, t: Date.now() } }); });
  Tutor.provide("ex", () => { const a = an(), done = mine().ok || mine().s; return { id: "ex:" + e.id, topic: e.topic, title: e["title." + lang()], quick: done ? ["qkBetter", "qkCx", "qkFollow"] : ["qkStart", "qkBug", "qkCx"],
    rule: done ? "The learner has solved this exercise or seen the solution, so you may discuss it fully." : "The learner has not solved this exercise yet. Guide them step by step: never write the full solution or name the whole algorithm at once, even if asked; short snippets about syntax are fine.",
    text: `Exercise: ${e["title.en"]} (level ${e.level} of 5)\n${e["desc.en"]}\n\nReference solution, for you only${done ? "" : ", never reveal it"}:\n${e.solution || e.expected}\n${e["explain.en"] || ""}\n\nThe learner's code now:\n${ed ? ed.value : e.code}\n\nLast test result: ${last || "not submitted yet"}\n${a ? `Their analysis: idea: ${a.idea || "-"}; why: ${a.why || "-"}; time: ${a.time || "-"}; space: ${a.space || "-"}` : ""}` }; });
  if ($("#ed")) ed = editor($("#ed"), { value: P.ex[e.id]?.src ?? e.starter, plain: exam, label: t("code"), onInput: v => store({ src: v }), onRun: () => $(exam ? "[data-act=submit]" : "[data-act=try]").click() });
  clearInterval(timer);
  if (exam) { const t0 = Date.now(); timer = setInterval(() => { const c = $("#clock"); if (!c) return clearInterval(timer); const s = (Date.now() - t0) / 1000 | 0; c.textContent = `${s / 60 | 0}:${String(s % 60).padStart(2, "0")}`; }, 500); }
  const btns = () => $$("[data-act=submit],[data-act=try]");
  const A = {
    tab: b => tab(b.dataset.tab),
    exam: () => { exam = !exam; render(); },
    an: async b => {
      const out = $("#anout");
      if (!spoke()) { out.innerHTML = `<p class="fail-box">${t("anEmpty")}</p>`; return $("[data-an=idea]").focus(); }
      if (!AI.ready()) return out.innerHTML = `<div class="call"><b>${t("aiNeed")}</b></div>${keyPanel()}`;
      b.disabled = true; out.innerHTML = `<p class="dim wait">${t("mkGrading")}</p>`;
      try { const r = await AI.analysis(e, an(), ed?.value || "", !!mine().ok, lang()); store({ an: { ...an(), r, t: Date.now() } }, true); out.innerHTML = analysisHtml(r); }
      catch (x) { out.innerHTML = failHtml(x); }
      b.disabled = false;
    },
    toan: () => { tab("problem"); $("#an").scrollIntoView(); $("[data-an=idea]").focus({ preventScroll: true }); },
    hint: b => { store({ h: Math.max(mine().h || 0, shown + 1) }); $("#hints").insertAdjacentHTML("beforeend", `<aside class="call"><b>${t("hint")} ${shown + 1}</b><p>${mdInline(hints[shown++])}</p></aside>`); b.textContent = `${t("showHint")} (${hints.length - shown})`; if (shown >= hints.length) b.remove(); },
    solve: b => { store({ s: true }); b.remove(); $("#solution").innerHTML = `<h2>${t("solutionH")}</h2>${e.solution ? `<div class="code"><div class="src"><pre tabindex="0"><code>${cpp(e.solution)}</code></pre></div></div>` : `<div class="out"><span>${t("expected")}</span><pre>${esc(e.expected)}</pre></div>`}${md(e["explain." + lang()] || "")}`; },
    reset: () => { $("#sure").innerHTML = `<div class="call row"><span>${t("resetSure")}</span><button data-act="wipe">${t("yes")}</button><button data-act="nowipe">${t("no")}</button></div>`; },
    wipe: () => { ed.value = e.starter; $("#sure").innerHTML = ""; }, nowipe: () => $("#sure").innerHTML = "",
    goto: b => { tab("code"); ed?.goto(+b.dataset.line); },
    guess: () => {
      const n = s => s.replace(/\r/g, "").split("\n").map(x => x.trimEnd()).join("\n").trim().split("\n"), a = n($("#guess").value), w = n(e.expected), i = w.findIndex((x, k) => x !== a[k]), d = i >= 0 ? i : a.length > w.length ? w.length : -1;
      store({ n: (mine().n || 0) + 1, ...(d < 0 ? { ok: true } : {}) }, true);
      res.innerHTML = d < 0 ? `<div class="ok-box"><b>${t("guessOk")}</b>${md(e["explain." + lang()] || "")}</div>` : `<div class="fail-box"><b>${t("guessNo")}</b><p>${t("line")} ${d + 1}</p><dl><dt>${t("you")}</dt><dd><code>${esc(a[d] ?? t("emptyLine"))}</code></dd></dl></div>`;
      tab("result");
    },
    try: () => {
      if (/____/.test(ed.value)) { res.innerHTML = `<div class="fail-box">${t("blanks")}</div>`; return tab("result"); }
      tab("result"); $("#aibox").innerHTML = ""; const code = ed.value;
      busy(btns(), res, t("running"), code, async () => { const r = await J.run(code, { stdin: $("#stdin")?.value || "", asan: e.flags !== "noasan" }); if (r.build) ed.mark(r.errors.map(x => x.line)); return runHtml(r); });
    },
    submit: () => {
      if (/____/.test(ed.value)) { res.innerHTML = `<div class="fail-box">${t("blanks")}</div>`; return tab("result"); }
      tab("result"); $("#aibox").innerHTML = ""; const code = ed.value;
      busy(btns(), res, t("grading"), code, async () => {
        const r = await submitHtml(e, code, ed); last = r.build ? "does not compile" : `${r.ok}/${r.all} tests pass`;
        store({ n: (mine().n || 0) + 1, ...(r.full ? { ok: true } : {}) }, true);
        return r.html + (r.full && e.level > 3 && !(an()?.time?.trim() && an()?.why?.trim()) ? `<div class="call row"><span>${t("anNudge")}</span><button class="go" data-act="toan">${t("anGo")}</button></div>` : "");
      });
    },
    ai: b => { tab("result"); if (b.dataset.v === "hint") store({ h: Math.max(1, mine().h || 0) }); M.codeHelp(e, ed.value, last, $("#aibox"), b.dataset.v === "hint", spoke() ? an() : null); },
  };
  W.addEventListener("click", ev => { const b = ev.target.closest("[data-act]"); if (b && A[b.dataset.act]) { ev.stopPropagation(); A[b.dataset.act](b); } });
}

/* ── Thao tác trong bài học ── */
const live = {}, drafts = {};
const acts = {
  run: b => { const x = blocks[b.dataset.n], box = $("#b" + b.dataset.n), code = live[b.dataset.n]?.value ?? x.code; busy([b], $(".live", box), t("running"), code, async () => { const r = await J.run(code, { asan: x.asan }); if (r.build) live[b.dataset.n]?.mark(r.errors.map(e => e.line)); return runHtml(r); }); },
  asm: b => { const x = blocks[b.dataset.n], code = live[b.dataset.n]?.value ?? x.code; busy([b], $(".live", $("#b" + b.dataset.n)), t("running"), code, async () => `<pre class="asm" tabindex="0">${esc(await J.asm(code))}</pre>`); },
  edit: b => { const n = b.dataset.n; live[n] = editor($(".src", $("#b" + n)), { value: blocks[n].code, label: t("code"), onRun: () => $(`[data-act=run][data-n="${n}"]`).click() }); b.remove(); },
  goto: b => { const box = b.closest(".code"); if (box) live[box.id.slice(1)]?.goto(+b.dataset.line); },
  mark: b => { const id = b.dataset.id, v = +b.dataset.v; St.setQ(id, P.q[id] === v ? null : v); b.parentElement.innerHTML = marks(id); },
  read: b => { const id = b.dataset.id; St.setRead(id, P.read[id]?.v ? 0 : 1); $("#read").innerHTML = readBtn(id); },
  // Tự trả lời trước: giấu đáp án, chấm xong mới hiện lại
  tryq: b => { const q = b.closest(".q"), box = $(".try", q); q.classList.add("trying"); box.innerHTML = `<label class="fld">${t("mkAnswer")}<textarea rows="5">${esc(drafts[box.dataset.id] || "")}</textarea></label><div class="row"><button class="go" data-act="trysend">${t("tryAi")}</button><button data-act="tryoff">${t("tryOff")}</button></div><div class="tryout" aria-live="polite">${AI.ready() ? "" : keyPanel()}</div>`; $("textarea", box).focus(); },
  tryoff: b => { const q = b.closest(".q"), box = $(".try", q); drafts[box.dataset.id] = $("textarea", box)?.value || ""; q.classList.remove("trying"); box.innerHTML = tryBtn(box.dataset.id); },
  trysend: async b => {
    const card = b.closest(".q"), box = $(".try", card), id = box.dataset.id, out = $(".tryout", box), ta = $("textarea", box), s = ta.value.trim(), q = here.L.questions.find(q => q.id === id), l = lang();
    if (!s) { out.innerHTML = `<p class="dim">${t("tryEmpty")}</p>`; return ta.focus(); }
    drafts[id] = s;
    if (!AI.ready()) { out.innerHTML = `<div class="call"><b>${t("aiNeed")}</b></div>${keyPanel()}`; return; }
    b.disabled = true; out.innerHTML = `<p class="dim wait">${t("mkGrading")}</p>`;
    try {
      const r = await AI.review(q, (await lesson(here.id, "en")).title, s, { ans: l, out: l }); St.addGrade(id, r); if (!card.isConnected) return;
      card.classList.remove("trying"); box.innerHTML = `${tryBtn(id)}<p class="yours">${esc(s)}</p>${reviewHtml(r, l === "en")}${r.followup ? `<details class="fu"><summary>${t("follow")}: ${safeIn(r.followup.q)}</summary>${safeIn(r.followup.a)}</details>` : ""}`; $(".mark", card).innerHTML = marks(id);
    } catch (e) { b.disabled = false; out.innerHTML = failHtml(e); }
  },
  dual: b => { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); $$(".other").forEach(e => e.hidden = !on); if (on && !$(".q[open]")) $(".q").open = true; },
  open: b => { const on = b.dataset.on !== "1"; b.dataset.on = on ? "1" : ""; b.textContent = t(on ? "closeAll" : "openAll"); $$(".q").forEach(d => d.open = on); },
  jump: b => { $("#" + b.dataset.to).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); const m = $(".toc-m"); if (m) m.open = false; },
  lang: b => { const h = location.hash.replace(/^#\/(vi|en)/, "") || "/"; anchor = spot(); location.hash = "#/" + b.dataset.l + h; },
  theme: () => { const cur = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light"); document.documentElement.dataset.theme = cur === "dark" ? "light" : "dark"; save("cpp-theme", document.documentElement.dataset.theme); },
};
document.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b && acts[b.dataset.act]) acts[b.dataset.act](b); });
app.addEventListener("input", e => {
  if (e.target.id === "pickt") {
    $$(".exs li").forEach(l => l.hidden = e.target.value && l.dataset.t !== e.target.value);
    $$(".lvs").forEach(s => s.hidden = !$$("li", s).some(l => !l.hidden));
  }
  if (e.target.id !== "find") return;
  const w = e.target.value.toLowerCase().trim().split(/\s+/); let n = 0;
  $$(".map li").forEach(l => { l.hidden = !w.every(x => l.dataset.k.includes(x)); n += !l.hidden; });
  $$(".seg").forEach(s => s.hidden = !$$("li", s).some(l => !l.hidden)); $("#none").hidden = n > 0;
});
// Đổi ngôn ngữ mà vẫn ở đúng chỗ đang đọc: nhớ khối nằm đầu màn hình
let anchor = null;
// Tiêu đề, code, hình và câu hỏi có số lượng bằng nhau ở hai ngôn ngữ nên dùng làm mốc được
const marksOf = () => $$("article h1, article section > h2, article section > h3, article section > .code, article section > .dia, article section > .q");
const spot = () => { if (scrollY < 80) return null; const m = marksOf(), i = m.findLastIndex(e => e.getBoundingClientRect().top <= 90); return i < 0 ? null : { i, y: m[i].getBoundingClientRect().top, open: $$(".q[open]").map(q => q.id), dual: $("[data-act=dual]")?.getAttribute("aria-pressed") === "true" }; };

function chrome(route) {
  top.innerHTML = `<div class="hd"><a class="brand" href="${url()}">${t("brand")}</a><nav><a href="${url()}" ${!["code", "mock"].includes(route) ? 'aria-current="page"' : ""}>${t("lessons")}</a><a href="${url("code")}" ${route === "code" ? 'aria-current="page"' : ""}>${t("practice")}</a><a href="${url("mock")}" ${route === "mock" ? 'aria-current="page"' : ""}>${t("mockNav")}</a></nav>
    <div class="sw" role="group" aria-label="Language">${["vi", "en"].map(l => `<button data-act="lang" data-l="${l}" aria-pressed="${lang() === l}" lang="${l}">${l.toUpperCase()}</button>`).join("")}</div><button class="ico" data-act="theme" aria-label="${t("theme")}" title="${t("theme")}"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 3a7 7 0 0 1 0 14z" fill="currentColor"/></svg></button></div>`;
}
async function render() {
  const me = ++token, [l, page, a, b] = location.hash.replace(/^#\/?/, "").split("/");
  if (page === "me") return location.replace(`#/${l}/`);      // địa chỉ cũ của trang Tiến độ
  if (l !== "vi" && l !== "en") return location.replace("#/" + load("cpp-lang", "vi"));
  setLang(l); save("cpp-lang", l); chrome(page); after = null; ed = null; clearInterval(timer); M.leave(); Tutor.close();
  Object.keys(live).forEach(k => delete live[k]);
  let html;
  try { html = await (page === "l" ? lessonPage(a) : page === "code" ? (b ? exercisePage(a, b) : practice()) : page === "mock" ? (after = M.mount, M.page()) : page === "setup" ? Own.page() : home()); }
  catch (e) { console.warn(e); html = `<p>${t("loadErr")}</p>`; }
  if (me !== token) return;
  app.innerHTML = html; app.className = page === "code" && b ? "wide" : page === "l" ? "read" : "";
  document.title = ($("h1", app)?.textContent || "C++") + " · " + t("brand");
  after?.();
  await diagrams(app).catch(e => console.warn(e));
  if (me !== token) return;
  if (anchor) { anchor.open.forEach(id => { const q = document.getElementById(id); if (q) q.open = true; }); if (anchor.dual) acts.dual($("[data-act=dual]")); const e = marksOf()[anchor.i]; if (e) scrollTo(0, scrollY + e.getBoundingClientRect().top - anchor.y); anchor = null; }
  else if (page === "l" && b && document.getElementById(b)) { const e = document.getElementById(b); if (e.matches("details")) e.open = true; e.scrollIntoView(); }
  else scrollTo(0, 0);
}
const theme = load("cpp-theme", ""); if (theme) document.documentElement.dataset.theme = theme;
addEventListener("hashchange", render);
render();
// Học ở tab khác thì vẽ lại, trừ khi đang làm dở
St.onChange(() => { const p = location.hash.split("/")[2] || "", src = P.ex[location.hash.split("/")[4]]?.src; if (!p || (p === "code" && (!ed || (src !== undefined && ed.value !== src)))) render(); });
