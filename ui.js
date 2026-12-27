// Mảnh giao diện nhỏ dùng ở nhiều trang
import { esc } from "./util.js";
import { t } from "./i18n.js";
import { url } from "./core.js";
import { icon } from "./icons.js";

// Hàng nút lọc: list gồm [giá trị, chữ, số lượng]
export const chips = (key, cur, list, label) => `<div class="chips" role="group" aria-label="${esc(label)}">${list.map(([v, s, n]) => `<button data-f="${key}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${s}${n === undefined ? "" : `<small>${n}</small>`}</button>`).join("")}</div>`;
export const findBox = (cur, label) => `<label class="find">${icon("search", 18)}<input type="search" id="find" data-f="q" value="${esc(cur)}" placeholder="${label}" aria-label="${label}"></label>`;
// Hai trang đi đôi với nhau: ngân hàng câu hỏi và thẻ nhớ, bài tập và chạy thử
const PAIR = { q: [["q", "help", "bank"], ["cards", "cards", "cards"]], code: [["code", "code", "exList"], ["play", "term", "play"]] };
export const sub = (pair, cur) => `<nav class="sub" aria-label="${t(cur === "q" || cur === "cards" ? "bankNav" : "practice")}">${PAIR[pair].map(([p, ic, k]) => `<a href="${url(p)}" ${p === cur ? 'aria-current="page"' : ""}>${icon(ic, 18)}${t(k)}</a>`).join("")}</nav>`;
export const topicOptions = (groups, S, cur, lang) => `<option value="">${t("allTopics")}</option>${groups.map(g => { const o = g.topics.filter(x => S[x.id]); return o.length ? `<optgroup label="${esc(g[lang])}">${o.map(x => `<option value="${x.id}" ${x.id === cur ? "selected" : ""}>${esc(x[lang])}</option>`).join("")}</optgroup>` : ""; }).join("")}`;
export const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : 0;
export const meter = (a, b, cls = "") => `<span class="meter ${cls}" role="img" aria-label="${a}/${b}"><i style="width:${pct(a, b)}%"></i></span>`;
