// Tra cứu nhanh: các bảng tóm tắt gom từ mọi bài, xem lại trước giờ phỏng vấn, in ra được
import { esc, md, mdInline, parseLesson } from "../util.js";
import { t, lang } from "../i18n.js";
import { $, get } from "../core.js";
import { icon } from "../icons.js";
import { heads, watch, leave as stop } from "./lesson.js";

export const page = async () => {
  const L = parseLesson(await get(`content/${lang()}/ref.md`)), toc = `<ol>${L.parts.map((p, k) => `<li><button data-act="jump" data-to="s${k}">${esc(p.head)}</button></li>`).join("")}</ol>`;
  return `<div class="lesson gray"><article class="ref"><h1>${esc(L.title)}</h1><p class="hook">${mdInline(L.hook)}</p><div class="row"><button id="print">${icon("sheet", 17)}${t("print")}</button></div>
    <details class="toc-m"><summary><span id="where">${t("toc")}</span>${icon("down", 18)}</summary>${toc}</details>
    ${L.parts.map((p, k) => `<section id="s${k}"><h2>${esc(p.head)}</h2>${md(p.body)}</section>`).join("")}</article><nav class="toc" aria-label="${t("toc")}"><b>${t("toc")}</b>${toc}</nav></div>`;
};
export function mount() { heads(); watch(); $("#print").onclick = () => print(); }
export const leave = stop;
