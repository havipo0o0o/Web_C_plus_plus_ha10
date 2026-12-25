// Phỏng vấn thử: chọn câu, trả lời bằng chữ hoặc giọng nói, AI hoặc tự chấm, tổng kết cuối buổi
import { esc, mdInline, md, load, save } from "./util.js";
import { t, lang, LEVEL } from "./i18n.js";
import { editor } from "./editor.js";
import * as AI from "./ai.js";

const LV = Object.keys(LEVEL), SEC = 180, SS = "cpp-mock", HK = "cpp-hist";
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const CFG = { kind: "mixed", topic: "", level: "junior", mode: "vi", n: 5, code: 0, ai: true, read: false, ...load("cpp-mock-cfg", {}) };
let C, S = (() => { try { return JSON.parse(sessionStorage.getItem(SS)); } catch { return null; } })(), root = null, timer = 0, ed = null, jobs = {};
export const init = ctx => C = ctx;
const keepS = () => { try { S ? sessionStorage.setItem(SS, JSON.stringify(S)) : sessionStorage.removeItem(SS); } catch {} };
const qLang = () => S.cfg.mode === "vi" ? "vi" : "en", outLang = () => S.cfg.mode === "en" ? "en" : "vi";
const opt = (v, s, cur) => `<option value="${v}" ${String(v) === String(cur) ? "selected" : ""}>${esc(s)}</option>`;
// Chữ do AI viết: chỉ cho in đậm, nghiêng và `code`, không cho link hay HTML
const safeIn = s => mdInline(s.replace(/\]\(/g, "] ("));
const safe = s => s.split(/\n{2,}/).map(p => /^```/.test(p.trim()) ? `<pre><code>${esc(p.replace(/```\w*\n?/g, ""))}</code></pre>` : `<p>${safeIn(p)}</p>`).join("");
const ul = a => `<ul>${a.map(x => `<li>${safe(x).replace(/^<p>|<\/p>$/g, "")}</li>`).join("")}</ul>`;
const clock = s => `${s / 60 | 0}:${String(s % 60).padStart(2, "0")}`;
const badge = n => `<strong class="score ${n >= 7 ? "hi" : n >= 5 ? "mid" : "lo"}">${n}<small>/10</small></strong>`;
export const errText = e => t("ai_" + (e?.kind || "server"));

/* ── Khung nhập key, dùng cả ở trang luyện code ── */
export const keyPanel = () => `<div class="keybox">${AI.key() ? `<p>${t("keyHave")} ${t(AI.remembered() ? "keyKept" : "keyTab")}</p><div class="row"><button data-key="clear">${t("keyClear")}</button></div>`
  : `<label class="fld">${t("keyLabel")}<input type="password" class="keyin" autocomplete="off" spellcheck="false" placeholder="sk-…"></label><label class="ck"><input type="checkbox" class="keyrem"> ${t("keyRemember")}</label><div class="row"><button class="go" data-key="save">${t("keySave")}</button><a href="https://platform.deepseek.com/api_keys" target="_blank" rel="noopener">${t("keyGet")}</a></div>`}<p class="dim small">${t("keyNote")}</p></div>`;
document.addEventListener("click", ev => {
  const b = ev.target.closest("[data-key]"); if (!b) return;
  const box = b.closest(".keybox"), v = $(".keyin", box)?.value.trim();
  if (b.dataset.key === "save") { if (!v) return $(".keyin", box).focus(); AI.setKey(v, $(".keyrem", box).checked); } else AI.setKey("");
  box.outerHTML = keyPanel();
  if (root?.isConnected && !S) setup();
});

/* ── Chọn câu hỏi ── */
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Lấy n phần tử, lần nào cũng ưu tiên chủ đề (và mức độ) đã dùng ít nhất
function spread(pool, n, used = {}) {
  const out = [], rest = shuffle([...pool]);
  while (out.length < n && rest.length) {
    let k = 0, best = Infinity;
    rest.forEach((x, i) => { const v = (used[x.topic] || 0) * 10 + (used[x.level] || 0); if (v < best) { best = v; k = i; } });
    const x = rest.splice(k, 1)[0]; used[x.topic] = (used[x.topic] || 0) + 1; used[x.level] = (used[x.level] || 0) + 1; out.push(x);
  }
  return out;
}
async function pools(c) {
  const [B, { groups }] = await Promise.all([C.brief(), C.index()]);
  const ok = id => c.kind !== "topic" || !c.topic || c.topic === id || groups.some(g => "g:" + g.color === c.topic && g.topics.some(x => x.id === id));
  const T = Object.entries(B).filter(([id]) => ok(id));
  let q = T.flatMap(([topic, s]) => s.q.map(([id, level]) => ({ type: "q", topic, id, level })));
  if (c.kind === "weak") q = q.filter(x => C.P.q[x.id] === 0);
  const e = T.flatMap(([topic, s]) => s.e.filter(x => x.level >= 3).map(x => ({ type: "code", topic, id: x.id, level: x.level })));
  return { q, e };
}
export async function choose(c) {
  const { q, e } = await pools(c), lv = LV.indexOf(c.level), used = {};
  let items = [];
  if (lv < 0) items = spread(q, c.n, used);
  else for (let d = 0; d < 4 && items.length < c.n; d++) {   // thiếu câu đúng mức thì lấy mức gần nhất
    const near = q.filter(x => Math.abs(LV.indexOf(x.level) - lv) === d);
    if (c.kind === "real" && d === 0 && lv > 0) { const warm = spread(q.filter(x => LV.indexOf(x.level) === lv - 1), Math.floor(c.n / 3), used); items.push(...warm); }
    items.push(...spread(near.filter(x => !items.includes(x)), c.n - items.length, used));
  }
  if (c.kind === "real" || lv < 0) items.sort((a, b) => LV.indexOf(a.level) - LV.indexOf(b.level));
  const hard = e.filter(x => lv < 0 || (lv < 2 ? x.level < 5 : x.level > 3));
  return [...items, ...spread(hard.length ? hard : e, +c.code)];
}

/* ── Giọng nói ── */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function stopMic() { if (rec) { const r = rec; rec = null; r.onend = null; try { r.stop(); } catch {} } $$("[data-m=mic]").forEach(b => { b.setAttribute("aria-pressed", "false"); b.textContent = t("mic"); }); }
function mic(box, l) {
  if (rec) return stopMic();
  const r = rec = new SR(), msg = $("#micmsg"); let base = "", said = "";
  const join = () => (base && said ? base.replace(/\s*$/, " ") : base) + said;
  r.lang = l === "en" ? "en-US" : "vi-VN"; r.interimResults = true; r.continuous = !/Android/i.test(navigator.userAgent);
  const begin = () => { base = box.value; said = ""; try { r.start(); } catch {} };
  r.onresult = e => { said = [...e.results].map(x => x[0].transcript.trim()).join(" "); box.value = join(); box.dispatchEvent(new Event("input", { bubbles: true })); box.scrollTop = 1e6; };
  r.onerror = e => { if (e.error === "no-speech" || e.error === "aborted") return; msg.textContent = t(e.error === "not-allowed" || e.error === "service-not-allowed" ? "micNo" : "micErr"); stopMic(); };
  r.onend = () => rec === r && begin();      // trình duyệt tự ngắt khi im lặng thì nghe tiếp
  msg.textContent = t("micOn"); $$("[data-m=mic]").forEach(b => { b.setAttribute("aria-pressed", "true"); b.textContent = t("micStop"); }); begin();
}
const canSay = "speechSynthesis" in window;
function say(s, l) {
  if (!canSay) return; speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(s.replace(/[`*]/g, "")); u.lang = l === "en" ? "en-US" : "vi-VN"; u.rate = .95;
  const v = speechSynthesis.getVoices().find(v => v.lang.replace("_", "-").startsWith(l)); if (v) u.voice = v;
  speechSynthesis.speak(u);
}
export function leave() { stopMic(); if (canSay) speechSynthesis.cancel(); clearInterval(timer); root = null; }

/* ── Trang ── */
export const page = async () => `<div id="mock"><h1>${t("mock")}</h1></div>`;
export async function mount() { root = $("#mock"); if (S) return S.end ? result() : step(); return setup(); }

async function setup() {
  const { groups } = await C.index(), B = await C.brief(), weak = Object.values(C.P.q).filter(v => v === 0).length, h = load(HK, []);
  if (!root) return;
  const f = (k, label, body) => `<label class="fld" data-f="${k}">${label}<select data-c="${k}">${body}</select></label>`;
  root.innerHTML = `<h1>${t("mock")}</h1><p class="lead">${t("mockSub")}</p>
  <div class="setup">${f("kind", t("mkKind"), opt("mixed", t("mkMixed"), CFG.kind) + opt("topic", t("mkTopic"), CFG.kind) + opt("weak", `${t("mkWeak")} (${weak})`, CFG.kind) + opt("real", t("mkReal"), CFG.kind))}
  ${f("topic", t("filterTopic"), groups.map(g => { const o = g.topics.filter(x => B[x.id]); return o.length ? `<optgroup label="${esc(g[lang()])}">${opt("g:" + g.color, t("mkGroup") + ": " + g[lang()], CFG.topic)}${o.map(x => opt(x.id, x[lang()], CFG.topic)).join("")}</optgroup>` : ""; }).join(""))}
  ${f("level", t("mkLevel"), LV.map(l => opt(l, LEVEL[l], CFG.level)).join("") + opt("all", t("mkAll"), CFG.level))}
  ${f("mode", t("mkLang"), opt("vi", "Tiếng Việt", CFG.mode) + opt("en", "English", CFG.mode) + opt("envi", t("mkEnVi"), CFG.mode))}
  ${f("n", t("mkN"), [5, 10, 15].map(n => opt(n, `${n} ${t("qs")}`, CFG.n)).join(""))}
  ${f("code", t("mkCode"), [0, 1, 2].map(n => opt(n, n || t("zero"), CFG.code)).join(""))}</div>
  <p id="mkhelp" class="dim"></p>
  ${canSay ? `<label class="ck"><input type="checkbox" data-c="read" ${CFG.read ? "checked" : ""}> ${t("mkRead")}</label>` : ""}
  <h2>${t("mkGrade")}</h2><div class="row seg2" role="group">${[[true, "gradeAi"], [false, "gradeSelf"]].map(([v, k]) => `<button data-m="ai" data-v="${v}" aria-pressed="${CFG.ai === v}">${t(k)}</button>`).join("")}</div>
  <div id="kbox">${CFG.ai ? keyPanel() : `<p class="dim">${t("selfNote")}</p>`}</div>
  <div class="row"><button class="go big" data-m="start">${t("mkStart")}</button></div><p id="mkerr" class="fail-box" hidden></p>
  ${h.length ? `<h2>${t("hist")}</h2><div class="scroll" tabindex="0"><table><thead><tr><th>${t("hDate")}</th><th>${t("mkKind")}</th><th>${t("mkLevel")}</th><th>${t("mkN")}</th><th>${t("hScore")}</th><th>${t("hEn")}</th></tr></thead><tbody>${h.slice(0, 12).map(x => `<tr><td>${new Date(x.at).toLocaleDateString(lang() === "en" ? "en-GB" : "vi-VN")}</td><td>${t({ mixed: "mkMixed", topic: "mkTopic", weak: "mkWeak", real: "mkReal" }[x.kind])}</td><td>${esc(LEVEL[x.level] || t("mkAll"))}</td><td>${+x.n}</td><td>${x.avg ?? "–"}</td><td>${x.en ?? "–"}</td></tr>`).join("")}</tbody></table></div>` : ""}`;
  const sync = () => { $("[data-f=topic]", root).hidden = CFG.kind !== "topic"; $("#mkhelp").textContent = CFG.kind === "real" ? t("realHelp") : CFG.kind === "weak" ? t(weak ? "weakHelp" : "weakNone") : ""; };
  root.onchange = e => { const k = e.target.dataset.c; if (!k) return; CFG[k] = e.target.type === "checkbox" ? e.target.checked : k === "n" || k === "code" ? +e.target.value : e.target.value; save("cpp-mock-cfg", CFG); sync(); };
  sync(); root.onclick = click;
}
async function start() {
  const err = k => { const e = $("#mkerr"); e.hidden = false; e.textContent = t(k); };
  if (CFG.kind === "topic") CFG.topic = $("[data-c=topic]").value;
  if (CFG.ai && !AI.key()) { err("ai_key"); return $(".keyin")?.focus(); }
  const items = await choose(CFG);
  if (!items.some(x => x.type === "q")) return err("weakNone");
  S = { cfg: { ...CFG }, items, i: 0, ans: items.map(() => ({})), at: Date.now(), end: false }; jobs = {}; keepS(); step();
}

const names = async () => Object.fromEntries((await C.index()).groups.flatMap(g => g.topics.map(x => [x.id, x[lang()]])));
const find = async (x, l) => (await C.lesson(x.topic, l)).questions.find(q => q.id === x.id);
async function step() {
  stopMic(); clearInterval(timer); if (canSay) speechSynthesis.cancel();
  if (S.i >= S.items.length) return finish();
  const i = S.i, x = S.items[i], a = S.ans[i], real = S.cfg.kind === "real", top = `<div class="mk-top"><span>${t(x.type === "q" ? "mkQ" : "mkEx")} ${i + 1}/${S.items.length}</span>${x.type === "q" ? C.lvl(x.level) : ""}<strong id="mkclock"></strong><button data-m="quit">${t("mkQuit")}</button></div><progress max="${S.items.length}" value="${i}"></progress><div id="mkq"></div>`;
  if (x.type === "code") return codeStep(x, a, top);
  const q = await find(x, qLang()), nm = await names(); if (!root) return;
  root.innerHTML = `${top}<p class="dim">${real ? "" : esc(nm[x.topic])}</p><h1 class="ask" lang="${qLang()}">${mdInline(q.q)}</h1>
    ${canSay ? `<button data-m="say">${t("mkSay")}</button>` : ""}
    <label class="fld">${t("mkAnswer")}<textarea id="ans" rows="7" lang="${qLang()}" placeholder="${t(qLang() === "en" ? "ansEn" : "ansVi")}"></textarea></label>
    ${SR ? `<div class="row"><button data-m="mic" aria-pressed="false">${t("mic")}</button><span id="micmsg" class="dim small" role="status">${t("micNote")}</span></div>` : ""}
    <div class="row" id="mkbar"><button class="go" data-m="send">${t(S.cfg.ai || real ? "mkSend" : "mkSelf")}</button><button data-m="skip">${t("mkSkip")}</button></div><div id="fb" aria-live="polite"></div>`;
  const box = $("#ans"); box.value = a.text || "";
  box.oninput = () => { a.text = box.value; keepS(); };
  box.onkeydown = e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && $("[data-m=send]")) act.send(); };
  root.onclick = click; root.onchange = null; scrollTo(0, 0);
  if (a.sent) return feedback();
  if (S.cfg.read) say(q.q, qLang());
  if (real) { a.t0 ??= Date.now(); const tick = () => { const left = SEC - ((Date.now() - a.t0) / 1000 | 0), c = $("#mkclock"); if (!c) return clearInterval(timer); c.textContent = clock(Math.max(0, left)); c.classList.toggle("late", left <= 30); if (left <= 0) act.send(); }; tick(); timer = setInterval(tick, 500); }
}
async function codeStep(x, a, top) {
  const e = (await C.exercises(x.topic)).find(e => e.id === x.id); if (!root) return;
  root.innerHTML = `${top}<h1 class="ask">${esc(e["title." + lang()])}</h1><p class="dim">${e.time ? `${e.time} ${t("min")}` : ""}</p>${md(e["desc." + lang()])}<div id="ed"></div>
    <div class="row"><button class="go" data-m="judge">${t("submit")}</button><button data-m="next">${t(S.i + 1 < S.items.length ? "mkNext" : "mkEnd")}</button></div><div id="fb" aria-live="polite"></div>`;
  ed = editor($("#ed"), { value: a.src ?? e.starter, plain: S.cfg.kind === "real", label: t("code"), onInput: v => { a.src = v; keepS(); }, onRun: () => act.judge() });
  root.onclick = click; root.onchange = null; root.ex = e; scrollTo(0, 0);
}

/* ── Nhận xét từng câu ── */
function grade(i) {      // một câu chỉ gọi AI một lần, kể cả khi vẽ lại trang
  return jobs[i] ??= (async () => {
    const x = S.items[i], a = S.ans[i], q = await find(x, qLang());
    try { a.review = a.text.trim() ? await AI.review(q, (await C.lesson(x.topic, "en")).title, a.text, { ans: qLang(), out: outLang() }) : blank(q); a.err = null; weakMark(x.id, a.review.score); }
    catch (e) { a.err = e.kind || "server"; delete jobs[i]; }
    keepS(); return a;
  })();
}
const blank = q => ({ score: 0, right: [], missing: q.key, wrong: [], better: q.short, followup: null, english: null });
const weakMark = (id, n) => { if (n < 6) C.P.q[id] = 0; else if (C.P.q[id] === 0) delete C.P.q[id]; C.keep(); };
const reviewHtml = (r, en) => `<div class="rv"><div class="rv-h">${badge(r.score)}<span>${t(r.score >= 7 ? "rvPass" : r.score >= 5 ? "rvNear" : "rvFail")}</span></div>
  ${r.right.length ? `<h4 class="g">${t("rvRight")}</h4>${ul(r.right)}` : ""}${r.missing.length ? `<h4 class="m">${t("rvMiss")}</h4>${ul(r.missing)}` : ""}
  ${r.wrong.length ? `<h4 class="b">${t("rvWrong")}</h4><ul>${r.wrong.map(w => `<li>${w.said ? `<q>${esc(w.said)}</q><br>` : ""}${safeIn(w.fix)}</li>`).join("")}</ul>` : ""}
  ${r.better ? `<h4>${t("rvBetter")}</h4><div class="better" lang="${en ? "en" : "vi"}">${safe(r.better)}${canSay ? `<button data-m="sayb" data-l="${en ? "en" : "vi"}">${t("mkListen")}</button>` : ""}</div>` : ""}
  ${r.english ? `<h4>${t("rvEn")}${r.english.score === null ? "" : `: ${r.english.score}/10`}</h4>${r.english.fixes.length ? `<ul>${r.english.fixes.map(w => `<li>${w.said ? `<q>${esc(w.said)}</q><br>` : ""}<span lang="en">${esc(w.better)}</span></li>`).join("")}</ul>` : ""}${r.english.tip ? safe(r.english.tip) : ""}` : ""}</div>`;
const nextBtn = () => `<div class="row"><button class="go" data-m="next">${t(S.i + 1 < S.items.length ? "mkNext" : "mkEnd")}</button><a class="btn" href="${C.url("l", S.items[S.i].topic)}" target="_blank">${t("mkLesson")}</a></div>`;
async function feedback() {
  const i = S.i, a = S.ans[i], fb = $("#fb"); $("#mkbar").hidden = true; $("#ans").readOnly = true; $("[data-m=mic]")?.closest(".row").remove();
  if (!S.cfg.ai) return selfGrade(a, fb);
  if (!a.review) { fb.innerHTML = `<p class="dim wait">${t("mkGrading")}</p>`; await grade(i); if (!root || S?.i !== i) return; }
  const now = $("#fb"); if (!now) return;
  if (a.err) { now.innerHTML = `<div class="fail-box"><p>${errText({ kind: a.err })}</p></div>${a.err === "key" ? keyPanel() : ""}<div class="row"><button class="go" data-m="again">${t("mkRetry")}</button><button data-m="toself">${t("mkToSelf")}</button><button data-m="next">${t("mkNext")}</button></div>`; return; }
  const f = a.review.followup, u = a.fu;
  now.innerHTML = reviewHtml(a.review, qLang() === "en") + (f ? `<div class="fu"><h4>${t("follow")}</h4><p class="fuq" lang="${qLang()}">${safeIn(f.q)}</p>${u?.review ? `<div class="rv-h">${badge(u.review.score)}</div>${safe(u.review.comment)}<h4>${t("rvBetter")}</h4><div lang="${qLang()}">${safe(u.review.better)}</div>`
    : `<textarea id="fu" rows="4" aria-label="${t("mkAnswer")}" lang="${qLang()}">${esc(u?.text || "")}</textarea><div class="row"><button data-m="fsend">${t("mkSend")}</button>${SR ? `<button data-m="mic" aria-pressed="false">${t("mic")}</button><span id="micmsg" class="dim small" role="status"></span>` : ""}</div><div id="fuerr"></div>`}</div>` : "") + nextBtn();
}
// Tự chấm: đánh dấu những ý mình đã nói được
const selfBox = (i, q) => { const a = S.ans[i]; a.self ??= q.key.map(() => false); a.review ??= { ...blank(q), self: true };
  return `<div class="selfb"><h4>${t("selfAsk")}</h4>${q.key.map((k, j) => `<label class="ck"><input type="checkbox" data-i="${i}" data-k="${j}" ${a.self[j] ? "checked" : ""}> <span>${mdInline(k)}</span></label>`).join("")}<p class="selfn">${badge(a.review.score)}</p></div>`; };
const selfTick = async e => {
  const { i, k } = e.target.dataset; if (!k) return;
  const a = S.ans[i], q = await find(S.items[i], qLang()); a.self[k] = e.target.checked;
  const n = Math.round(a.self.filter(Boolean).length / q.key.length * 10);
  a.review = { ...blank(q), score: n, missing: q.key.filter((_, j) => !a.self[j]), self: true }; weakMark(q.id, n); keepS();
  e.target.closest(".selfb").querySelector(".selfn").innerHTML = badge(n);
  if (S.end) total();
};
async function selfGrade(a, fb) {
  const q = await find(S.items[S.i], qLang());
  fb.innerHTML = `<div class="rv">${selfBox(S.i, q)}<h4>${t("q30")}</h4>${md(q.short)}${q.trap ? `<h4 class="b">${t("trap")}</h4>${md(q.trap)}` : ""}</div>${nextBtn()}`;
  if (!a.self.some(Boolean)) weakMark(q.id, 0); keepS(); root.onchange = selfTick;
}
const go = async () => { S.i++; keepS(); await step(); };
const act = {
  ai: b => { CFG.ai = b.dataset.v === "true"; save("cpp-mock-cfg", CFG); setup(); },
  start, quit: () => { $("#mkq").innerHTML = `<div class="call row"><span>${t("mkQuitSure")}</span><button data-m="fin">${t("mkFinish")}</button><button data-m="drop">${t("mkDrop")}</button><button data-m="stay">${t("stay")}</button></div>`; },
  stay: () => $("#mkq").innerHTML = "", drop: () => { S = null; keepS(); stopMic(); clearInterval(timer); setup(); },
  fin: () => { const n = S.i + (S.ans[S.i]?.sent || S.ans[S.i]?.judge ? 1 : 0); if (!n) return act.drop(); S.items.length = S.ans.length = n; S.i = S.items.length; keepS(); finish(); },
  say: async () => say((await find(S.items[S.i], qLang())).q, qLang()), sayb: b => say(b.parentElement.innerText.replace(b.textContent, ""), b.dataset.l),
  mic: b => mic($("#fu") || $("#ans"), qLang()),
  send: () => { const a = S.ans[S.i]; stopMic(); clearInterval(timer); a.text = $("#ans").value; if (!a.text.trim() && S.cfg.kind !== "real") { const f = $("#fb"); f.innerHTML = `<p class="dim">${t("mkEmpty")}</p>`; return $("#ans").focus(); } a.sent = true; keepS(); if (S.cfg.kind === "real") { if (S.cfg.ai) grade(S.i); return go(); } feedback(); },
  skip: () => { const a = S.ans[S.i]; a.text = ""; a.sent = true; if (S.cfg.kind === "real") { if (S.cfg.ai) grade(S.i); return go(); } keepS(); stopMic(); feedback(); },
  next: go, again: () => { S.ans[S.i].err = null; feedback(); }, toself: () => { const a = S.ans[S.i]; a.err = null; selfGrade(a, $("#fb")); },
  fsend: async b => {
    const a = S.ans[S.i], text = $("#fu").value.trim(); if (!text) return $("#fu").focus(); stopMic(); b.disabled = true; a.fu = { text }; b.textContent = t("mkGrading");
    try { a.fu.review = await AI.reviewFollow(await find(S.items[S.i], qLang()), a.review.followup, text, { ans: qLang(), out: outLang() }); keepS(); if (root) feedback(); }
    catch (e) { if (!root) return; b.disabled = false; b.textContent = t("mkSend"); $("#fuerr").innerHTML = `<p class="fail-box">${errText(e)}</p>`; }
  },
  judge: async () => {
    const a = S.ans[S.i], e = root.ex, fb = $("#fb"), src = ed.value; if (/____/.test(src)) return fb.innerHTML = `<div class="fail-box">${t("blanks")}</div>`;
    await C.busy($$("[data-m=judge]"), fb, t("grading"), src, async () => { const r = await C.submitHtml(e, src, ed); a.src = src; a.judge = r.build ? { ok: 0, all: 1, build: true } : { ok: r.ok, all: r.all }; keepS(); return r.html; });
  },
  redo: () => { S = null; keepS(); setup(); }, retry: async b => { b.disabled = true; await regrade(); result(); }, sum: b => { b.disabled = true; b.textContent = t("mkGrading"); final(); },
};
const click = e => { const b = e.target.closest("[data-m]"); if (b && act[b.dataset.m]) act[b.dataset.m](b); };

/* ── Tổng kết ── */
const regrade = async () => { const todo = S.ans.map((a, i) => i).filter(i => S.items[i].type === "q" && S.ans[i].sent && !S.ans[i].review); while (todo.length) await Promise.all(todo.splice(0, 3).map(grade)); };
const scoreOf = (x, a) => x.type === "code" ? (a.judge ? Math.round(a.judge.ok / a.judge.all * 10) : a.src || S.end ? 0 : null) : a.review?.score ?? null;
const mean = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null;
async function finish() {
  stopMic(); clearInterval(timer);
  if (S.cfg.ai) { root.innerHTML = `<h1>${t("mkDone")}</h1><p class="dim wait">${t("mkGrading")}</p>`; await regrade(); }
  if (!S) return;
  if (!S.end) {
    S.end = true;
    const sc = S.items.map((x, i) => scoreOf(x, S.ans[i])).filter(n => n !== null), en = S.ans.map(a => a.review?.english?.score).filter(n => typeof n === "number");
    if (sc.length) save(HK, [{ at: S.at, kind: S.cfg.kind, level: S.cfg.level, n: S.items.length, avg: mean(sc), en: mean(en) }, ...load(HK, [])].slice(0, 30));
    keepS();
  }
  if (root) result();
}
async function result() {
  const nm = await names(), rows = await Promise.all(S.items.map(async (x, i) => ({ x, a: S.ans[i], n: scoreOf(x, S.ans[i]), q: x.type === "q" ? await find(x, qLang()) : (await C.exercises(x.topic)).find(e => e.id === x.id) }))); if (!root) return;
  if (!S.cfg.ai) rows.forEach(r => r.box = r.x.type === "q" && selfBox(S.ans.indexOf(r.a), r.q));
  const avg = mean(S.items.map((x, i) => scoreOf(x, S.ans[i])).filter(n => n !== null)), en = mean(rows.map(r => r.a.review?.english?.score).filter(n => typeof n === "number")), by = {};
  rows.forEach(r => r.n !== null && (by[r.x.topic] ??= []).push(r.n));
  const low = Object.entries(by).map(([k, v]) => [k, mean(v)]).filter(([, v]) => v < 7).sort((a, b) => a[1] - b[1]).slice(0, 3), miss = rows.some(r => r.x.type === "q" && !r.a.review), F = S.final;
  const weak = F?.weak?.length ? F.weak.map(w => [w.topic, w.why]) : low.map(([k, v]) => [k, `${v}/10`]);
  root.innerHTML = `<h1>${t("mkDone")}</h1><div class="sum"><div id="avg">${avg === null ? "–" : badge(avg)}<span>${t("hScore")}</span></div>${en === null ? "" : `<div>${badge(en)}<span>${t("hEn")}</span></div>`}</div>
  ${avg === null ? "" : `<p class="lead">${t(avg >= 7 ? "sumOk" : avg >= 5 ? "sumNear" : "sumLow")}</p>`}
  ${miss && S.cfg.ai ? `<div class="fail-box"><p>${t("sumMiss")} ${errText({ kind: S.ans.find(a => a.err)?.err || "net" })}</p><button data-m="retry">${t("mkRetry")}</button></div>` : ""}
  ${F ? `<div class="rv">${safe(F.verdict)}${F.strengths.length ? `<h4 class="g">${t("sumGood")}</h4>${ul(F.strengths)}` : ""}</div>` : ""}
  ${weak.length ? `<h2>${t("sumWeak")}</h2><ul class="weak">${weak.map(([k, w]) => `<li><a href="${C.url("l", k)}">${esc(nm[k])}</a><span>${safeIn(w)}</span></li>`).join("")}</ul>` : ""}
  ${F?.plan.length ? `<h2>${t("sumPlan")}</h2>${ul(F.plan)}` : ""}
  ${S.cfg.ai && !F && !miss ? `<div class="row"><button data-m="sum">${t("sumAsk")}</button><span class="dim small">${t("sumAskNote")}</span></div><div id="ferr"></div>` : ""}
  <h2>${t("sumAll")}</h2>${rows.map(r => { const { x, a, n, q } = r; return `<details class="q"><summary><span>${x.type === "q" ? mdInline(q.q) : esc(q["title." + lang()])}</span>${n === null ? "" : badge(n)}</summary><div class="qa">${x.type === "q" ? `<h4>${t("mkYours")}</h4><p class="yours">${esc(a.text?.trim() || t("mkNoAns"))}</p>${r.box || (a.review && !a.review.self ? reviewHtml(a.review, qLang() === "en") : a.review?.missing.length ? `<h4 class="m">${t("rvMiss")}</h4>${ul(a.review.missing)}` : "")}<h4>${t("q30")}</h4>${md(q.short)}<p><a href="${C.url("l", x.topic)}">${esc(nm[x.topic])}</a></p>`
    : `<p>${a.judge ? a.judge.build ? t("compileErr") : `${a.judge.ok}/${a.judge.all} ${t("passed")}` : t("mkNoAns")}</p><p><a href="${C.url("code", x.topic, x.id)}">${t("mkOpenEx")}</a></p>`}</div></details>`; }).join("")}
  <div class="row"><button class="go" data-m="redo">${t("mkAgain")}</button></div>`;
  root.onclick = click; root.onchange = selfTick; scrollTo(0, 0);
}
const total = () => { const m = mean(S.items.map((x, i) => scoreOf(x, S.ans[i])).filter(n => n !== null)), e = $("#avg"); if (e) e.firstElementChild.outerHTML = badge(m); };
async function final() {
  const rows = await Promise.all(S.items.map(async (x, i) => { const a = S.ans[i], r = a.review; return x.type === "q" ? { topic: x.topic, level: x.level, question: (await find(x, "en")).q, score: r?.score, missing: r?.missing, wrong: r?.wrong?.map(w => w.fix), followup: a.fu?.review?.score } : { topic: x.topic, exercise: x.id, testsPassed: a.judge ? `${a.judge.ok}/${a.judge.all}` : "not attempted" }; }));
  try { S.final = await AI.report(rows, S.cfg.level === "all" ? "mixed levels" : S.cfg.level, outLang()); keepS(); if (root) result(); }
  catch (e) { const b = $("[data-m=sum]"); if (!b) return; b.disabled = false; b.textContent = t("mkRetry"); $("#ferr").innerHTML = `<p class="fail-box">${errText(e)}</p>`; }
}

/* ── AI xem code ở trang luyện code ── */
export async function codeHelp(e, src, res, out, hint) {
  if (!AI.key()) return out.innerHTML = `<div class="call"><b>${t("aiNeed")}</b></div>${keyPanel()}`;
  out.innerHTML = `<p class="dim wait">${t("aiReading")}</p>`;
  try {
    const r = await AI.code(e, src, res, lang(), hint);
    out.innerHTML = hint ? `<div class="rv">${r.seen ? safe(r.seen) : ""}<h4>${t("hint")}</h4>${safe(r.hint)}</div>`
      : `<div class="rv">${safe(r.summary)}${r.complexity ? `<p><b>${t("aiCx")}</b> ${safeIn(r.complexity)}</p>` : ""}${r.issues.length ? `<h4 class="b">${t("aiIssue")}</h4><ul>${r.issues.map(x => `<li>${x.where ? `<code>${esc(x.where)}</code><br>` : ""}${safeIn(x.fix)}</li>`).join("")}</ul>` : ""}${r.style.length ? `<h4>${t("aiStyle")}</h4>${ul(r.style)}` : ""}${r.next.length ? `<h4>${t("follow")}</h4>${ul(r.next)}` : ""}</div>`;
  } catch (x) { out.innerHTML = `<p class="fail-box">${errText(x)}</p>${x.kind === "key" ? keyPanel() : ""}`; }
}
