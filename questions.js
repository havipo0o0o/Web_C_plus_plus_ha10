// Một câu hỏi phỏng vấn: hiện đáp án, đánh dấu, tự trả lời để AI chấm. Dùng ở bài học và ngân hàng câu hỏi
import { esc, md, mdInline } from "./util.js";
import { t, lang } from "./i18n.js";
import { $, $$, lesson, lvl } from "./core.js";
import { icon } from "./icons.js";
import * as AI from "./ai.js";
import * as St from "./store.js";
import { safeIn, failHtml, keyPanel, reviewHtml } from "./aiui.js";

const { P } = St, drafts = {};
export const stateOf = id => P.q[id] === 1 ? "sure" : P.q[id] === 0 ? "weak" : "new";
const dot = id => { const s = stateOf(id); return `<i class="qs ${s}" title="${t("qs_" + s)}">${s === "sure" ? icon("check", 14) : s === "weak" ? "!" : ""}</i>`; };
const tryBtn = id => `<div class="row"><button data-act="tryq">${icon("edit", 17)}${t("tryQ")}</button>${P.g[id]?.length ? `<span class="dim small">${t("tryLast")} ${P.g[id].slice(0, 5).map(g => g.s).reverse().join(" → ")}/10</span>` : ""}</div>`;
const marks = id => [["markSure", 1], ["markWeak", 0]].map(([k, v]) => `<button data-act="mark" data-id="${id}" data-v="${v}" aria-pressed="${P.q[id] === v}">${t(k)}</button>`).join("") + `<button data-ask="q">${icon("chat", 17)}${t("askAi")}</button>`;
const other = () => lang() === "vi" ? "en" : "vi";

export const qBody = (q, o) => `<div class="try" data-id="${q.id}">${tryBtn(q.id)}</div>
  <div class="short"><b>${t("q30")}</b>${md(q.short)}</div>
  <div class="other" hidden lang="${other()}"><b>${mdInline(o.q)}</b>${md(o.short)}</div>
  <h4>${t("detail")}</h4>${md(q.detail)}
  ${q.follow.map(([a, b]) => `<h4>${t("follow")}</h4><p><strong>${mdInline(a)}</strong></p>${md(b)}`).join("")}
  ${q.trap ? `<aside class="call warn"><b>${t("trap")}</b>${md(q.trap)}</aside>` : ""}
  <div class="row mark" data-id="${q.id}">${marks(q.id)}</div>`;
// more: dòng nhỏ dưới câu hỏi (tên bài); body rỗng thì nội dung được tải khi mở
export const qRow = (topic, id, level, text, body = "", more = "") => `<details class="q" id="q-${id}" data-t="${topic}" data-id="${id}"><summary>${dot(id)}<span>${mdInline(text)}</span>${more ? `<small>${esc(more)}</small>` : ""}${lvl(level)}</summary><div class="qa">${body}</div></details>`;
export const both = async topic => Promise.all([lesson(topic), lesson(topic, other())]);
export async function fill(card) {      // tải đáp án của câu vừa mở
  const box = $(".qa", card), { t: topic, id } = card.dataset;
  if (box.childElementCount) return;
  box.innerHTML = `<p class="dim wait">${t("loading")}</p>`;
  try {
    const [L, O] = await both(topic), q = L.questions.find(q => q.id === id);
    box.innerHTML = qBody(q, O.questions.find(o => o.id === id) || q) + `<p><a href="#/${lang()}/l/${topic}/q-${id}">${t("inLesson")}: ${esc(L.title)}</a></p>`;
  } catch (e) { console.warn(e); box.innerHTML = `<p class="fail-box">${t("loadErr")}</p>`; }
}
const redot = card => { const d = $(".qs", card); if (d) d.outerHTML = dot(card.dataset.id); };

export const acts = {
  mark: b => { const id = b.dataset.id, v = +b.dataset.v, card = b.closest(".q"); St.setQ(id, P.q[id] === v ? null : v); b.parentElement.innerHTML = marks(id); if (card) redot(card); },
  // Tự trả lời trước: giấu đáp án, chấm xong mới hiện lại
  tryq: b => { const q = b.closest(".q"), box = $(".try", q); q.classList.add("trying"); box.innerHTML = `<label class="fld">${t("mkAnswer")}<textarea rows="5">${esc(drafts[box.dataset.id] || "")}</textarea></label><div class="row"><button class="go" data-act="trysend">${t("tryAi")}</button><button data-act="tryoff">${t("tryOff")}</button></div><div class="tryout" aria-live="polite">${AI.ready() ? "" : keyPanel()}</div>`; $("textarea", box).focus(); },
  tryoff: b => { const q = b.closest(".q"), box = $(".try", q); drafts[box.dataset.id] = $("textarea", box)?.value || ""; q.classList.remove("trying"); box.innerHTML = tryBtn(box.dataset.id); },
  trysend: async b => {
    const card = b.closest(".q"), { t: topic, id } = card.dataset, box = $(".try", card), out = $(".tryout", box), ta = $("textarea", box), s = ta.value.trim(), l = lang();
    if (!s) { out.innerHTML = `<p class="dim">${t("tryEmpty")}</p>`; return ta.focus(); }
    drafts[id] = s;
    if (!AI.ready()) { out.innerHTML = `<div class="call"><b>${t("aiNeed")}</b></div>${keyPanel()}`; return; }
    b.disabled = true; out.innerHTML = `<p class="dim wait">${t("mkGrading")}</p>`;
    try {
      const q = (await lesson(topic)).questions.find(q => q.id === id), r = await AI.review(q, (await lesson(topic, "en")).title, s, { ans: l, out: l }); St.addGrade(id, r); if (!card.isConnected) return;
      card.classList.remove("trying"); box.innerHTML = `${tryBtn(id)}<p class="yours">${esc(s)}</p>${reviewHtml(r, l === "en")}${r.followup ? `<details class="fu"><summary>${t("follow")}: ${safeIn(r.followup.q)}</summary>${safeIn(r.followup.a)}</details>` : ""}`; $(".mark", card).innerHTML = marks(id); redot(card);
    } catch (e) { b.disabled = false; out.innerHTML = failHtml(e); }
  },
  dual: b => { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); $$(".other").forEach(e => e.hidden = !on); if (on && !$(".q[open]")) $(".q").open = true; },
  open: b => { const on = b.dataset.on !== "1"; b.dataset.on = on ? "1" : ""; b.textContent = t(on ? "closeAll" : "openAll"); $$(".q").forEach(d => d.open = on); },
};
