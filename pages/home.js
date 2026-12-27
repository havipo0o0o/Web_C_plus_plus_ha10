// Trang đầu: việc hôm nay, bản đồ bài học và tiến độ
import { esc, fold } from "../util.js";
import { t, lang } from "../i18n.js";
import { $, $$, index, brief, all, finder, url } from "../core.js";
import { icon } from "../icons.js";
import { chips, findBox } from "../ui.js";
import * as St from "../store.js";
import * as Me from "../progress.js";
import { deck } from "./cards.js";

const { P } = St, F = { q: "", st: "" };
// Bài nên học tiếp: bài đang dở, rồi bài chưa xong kế sau nó, rồi bài đầu tiên chưa xong
async function today(list, S, st) {
  const cur = list.findIndex(x => x.id === P.last), open = x => st[x.id].k !== "done";
  const next = cur >= 0 && open(list[cur]) ? list[cur] : list.slice(cur + 1).find(open) || list.find(open) || list[0];
  const F = await finder(), at = P.at[next.id], part = at && F.find(x => x.id === next.id)?.s[at]?.[1], d = await deck(), n = d.due.length + d.fresh.length;
  // Bài code: trong các bài đã học, lấy bài chưa qua dễ nhất
  const used = list.filter(x => st[x.id].k !== "new"), ex = (used.length ? used : [next]).flatMap(x => S[x.id].e).filter(e => !P.ex[e.id]?.ok).sort((a, b) => a.level - b.level)[0];
  const nm = Object.fromEntries(list.map(x => [x.id, x[lang()]])), begun = list.some(x => st[x.id].k !== "new");
  const item = (href, cls, a, b, c, go) => `<a class="${cls}" href="${href}"><small>${a}</small><strong>${esc(b)}</strong><span>${esc(c)}</span><b>${go}${icon("right", 17)}</b></a>`;
  return `<div class="today">${item(url("l", next.id, ...(at ? ["s" + at] : [])), "main", t(begun ? "tdNext" : "tdFirst"), next[lang()], part || `${next.group[lang()]}`, t(at ? "cont" : "begin"))}
    ${item(url("cards"), "", t("tdCards"), n ? `${n} ${t("qs")}` : t("tdCards0"), n ? `${d.due.length} ${t("tdDue")}, ${d.fresh.length} ${t("tdFresh")}` : `${t("fcTom")} ${d.tomorrow} ${t("qs")}`, t("tdCardsGo"))}
    ${ex ? item(url("code", ex.topic, ex.id), "", t("tdCode"), ex["title." + lang()], nm[ex.topic], t("tdCodeGo")) : item(url("code"), "", t("tdCode"), t("tdCode0"), "", t("practice"))}</div>`;
}
const cell = (x, s) => { const total = s.qn + s.en, p = s.k === "done" ? 100 : Math.max(s.k === "doing" ? 6 : 0, Math.round((s.sure + s.ok) / total * 100));
  return `<li class="${s.k}" data-id="${x.id}" data-st="${s.k}" data-must="${x.must ? 1 : ""}" data-k="${esc(fold(x.vi + " " + x.en + " " + (x.tags || "")))}"><a href="${url("l", x.id)}"><b>${esc(x[lang()])}</b><span class="ps ${s.k}">${s.k === "done" ? icon("check", 14) + t("ps_done") : s.k === "doing" ? `${s.sure}/${s.qn} ${t("sure")}` : ""}</span>${x.must ? `<i title="${t("must")}">${icon("star", 13)}<span class="vh">${t("must")}</span></i>` : ""}${s.k === "doing" ? `<em style="width:${p}%"></em>` : ""}</a></li>`; };

export async function page() {
  const [{ groups }, S, list, me] = await Promise.all([index(), brief(), all(), Me.overview()]), st = Object.fromEntries(list.map(x => [x.id, Me.state(x.id, S[x.id])]));
  const by = k => list.filter(x => k === "must" ? x.must : st[x.id].k === k).length;
  return `<section class="hero"><h1>${t("h1")}</h1><p>${t("sub")}</p></section>${await today(list, S, st)}
  <section class="lib"><div class="lib-h"><h2>${t("mapH")}</h2>${findBox(F.q, t("search"))}</div>
  ${chips("st", F.st, [["", t("allX"), list.length], ["must", icon("star", 13) + t("must"), by("must")], ["new", t("ps_new"), by("new")], ["doing", t("ps_doing"), by("doing")], ["done", t("ps_done"), by("done")]], t("stLabel"))}
  <div class="map">${groups.map(g => { const T = g.topics.filter(x => st[x.id]); return T.length ? `<section class="band ${g.color}"><h3><span>${esc(g[lang()])}</span><small>${T.filter(x => st[x.id].k === "done").length}/${T.length} ${t("ovLessons")}</small></h3><ul>${T.map(x => cell(x, st[x.id])).join("")}</ul></section>` : ""; }).join("")}</div>
  <p id="none" class="empty" hidden>${t("none")}</p></section>
  <section id="me">${me}</section>`;
}
function filter() {
  const w = fold(F.q).trim().split(/\s+/); let n = 0;
  $$(".map li").forEach(l => { l.hidden = !w.every(x => l.dataset.k.includes(x)) || !!F.st && (F.st === "must" ? !l.dataset.must : l.dataset.st !== F.st); n += !l.hidden; });
  $$(".band").forEach(s => s.hidden = !$$("li", s).some(l => !l.hidden)); $("#none").hidden = n > 0;
  $$(".chips [data-f=st]").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === F.st));
}
export function mount() {
  const box = $("#app"); filter();
  box.oninput = e => { if (e.target.id === "find") { F.q = e.target.value; filter(); } };
  box.onclick = e => { const b = e.target.closest(".chips [data-f]"); if (b) { F.st = b.dataset.v; filter(); } };
}
export const leave = () => { const box = $("#app"); box.oninput = box.onclick = null; };
export const redraw = true;      // học ở tab khác thì vẽ lại
