// Ngân hàng câu hỏi: mọi câu phỏng vấn ở một chỗ, lọc theo mức, bài, trạng thái, rồi mở đáp án ngay tại dòng
import { fold } from "../util.js";
import { t, lang, LEVEL } from "../i18n.js";
import { $, $$, index, brief, finder } from "../core.js";
import { icon } from "../icons.js";
import { chips, findBox, sub, topicOptions } from "../ui.js";
import { P } from "../store.js";
import { qRow, fill, stateOf } from "../questions.js";

const F = { q: "", level: "", topic: "", st: "" }, STEP = 60;
let rows = [], shown = STEP;
const match = (r, skip) => (skip === "level" || !F.level || r.level === F.level) && (!F.topic || r.topic === F.topic) && (skip === "st" || !F.st || stateOf(r.id) === F.st) && (!F.q || fold(F.q).trim().split(/\s+/).every(w => r.k.includes(w)));

// #/vi/q/weak mở sẵn câu cần ôn, #/vi/q/smart-pointers mở sẵn một bài
export async function page(a) {
  const [{ groups }, S, find] = await Promise.all([index(), brief(), finder()]), nm = Object.fromEntries(find.map(x => [x.id, x.title]));
  if (a) { Object.assign(F, { q: "", level: "", topic: S[a] ? a : "", st: ["weak", "new", "sure"].includes(a) ? a : "" }); }
  rows = find.flatMap(x => x.q.map(([id, level, text]) => ({ id, level, text, topic: x.id, name: nm[x.id], k: fold(text + " " + x.title) }))); shown = STEP;
  return `${sub("q", "q")}<h1>${t("bankH")}</h1><p class="lead">${t("bankSub")}</p>
  <div class="filters">${findBox(F.q, t("bankFind"))}<label class="pick"><span>${t("filterTopic")}</span><select data-f="topic">${topicOptions(groups, S, F.topic, lang())}</select></label><div id="fl"></div></div>
  <div class="cnt"><p id="cnt" role="status"></p><div class="row"><button data-act="dual" aria-pressed="false">${t("dual")}</button><button id="todeck">${icon("cards", 18)}${t("toDeck")}</button></div></div>
  <div id="list"></div>`;
}
function draw() {
  const hit = rows.filter(r => match(r)), by = (key, v, skip) => rows.filter(r => match(r, skip) && (!v || (key === "st" ? stateOf(r.id) : r.level) === v)).length;
  $("#fl").innerHTML = chips("level", F.level, [["", t("allLv"), by("level", "", "level")], ...Object.keys(LEVEL).map(l => [l, LEVEL[l], by("level", l, "level")])], t("mkLevel")) + chips("st", F.st, [["", t("allSt"), by("st", "", "st")], ...["new", "weak", "sure"].map(s => [s, t("qs_" + s), by("st", s, "st")])], t("stLabel"));
  $("#cnt").textContent = `${hit.length} ${t("qs")}`; $("#todeck").disabled = !hit.length;
  $("#list").innerHTML = (hit.slice(0, shown).map(r => qRow(r.topic, r.id, r.level, r.text, "", F.topic ? "" : r.name)).join("") || `<p class="empty">${t("bankNone")}</p>`) + (hit.length > shown ? `<div class="row mid"><button id="more">${t("more")} (${hit.length - shown})</button></div>` : "");
}
export function mount() {
  draw(); const box = $("#app");
  box.oninput = e => { const k = e.target.dataset.f; if (k) { F[k] = e.target.value; shown = STEP; draw(); } };
  box.onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.f) { F[b.dataset.f] = b.dataset.v; shown = STEP; draw(); $(`[data-f="${b.dataset.f}"][data-v="${b.dataset.v}"]`)?.focus(); }
    else if (b.id === "more") { shown += STEP * 2; draw(); }
    else if (b.id === "todeck") { sessionStorage.setItem("cpp-deck", JSON.stringify(rows.filter(r => match(r)).map(r => r.id))); location.hash = `#/${lang()}/cards/pick`; }
  };
  $("#list").addEventListener("toggle", async e => { if (e.target.open && e.target.matches(".q")) { await fill(e.target); if ($("[data-act=dual]").getAttribute("aria-pressed") === "true") $$(".other", e.target).forEach(o => o.hidden = false); } }, true);
}
export const leave = () => { const box = $("#app"); box.oninput = box.onclick = null; };
export const redraw = () => $("#fl") && !$(".q[open]") && draw();
