// Khung trang: thanh trên, thanh dưới trên điện thoại, chuyển trang theo địa chỉ sau dấu #
import { load, save } from "./util.js";
import { t, lang, setLang } from "./i18n.js";
import { $, $$, index, brief, lesson, exercises, url, lvl } from "./core.js";
import { icon } from "./icons.js";
import * as St from "./store.js";
import * as Me from "./progress.js";
import * as M from "./interview.js";
import * as Tutor from "./tutor.js";
import * as Block from "./blocks.js";
import * as Ask from "./questions.js";
import * as Find from "./search.js";
import * as Prefs from "./settings.js";
import * as Home from "./pages/home.js";
import * as Lesson from "./pages/lesson.js";
import * as Bank from "./pages/bank.js";
import * as Cards from "./pages/cards.js";
import * as Code from "./pages/code.js";
import * as Play from "./pages/play.js";
import * as Ref from "./pages/ref.js";
import * as Own from "./setup.js";

const app = $("#app"), top = $("#top"), tabs = $("#tabs"), root = document.documentElement;
const ctx = { index, brief, lesson, exercises, url, lvl, P: St.P, submitHtml: Block.submitHtml, busy: Block.busy };
M.init(ctx); Me.init(ctx);
// Địa chỉ -> trang. Mỗi trang có page() trả về HTML, và có thể có mount(), leave(), redraw()
const PAGES = { "": [Home, "home"], l: [Lesson, "read"], q: [Bank, ""], cards: [Cards, ""], code: [Code, ""], play: [Play, "wide"], mock: [M, ""], ref: [Ref, "read"], setup: [Own, ""] };
const NAV = [["", "lessons", "book", ["", "l"]], ["q", "bankNav", "help", ["q", "cards"]], ["code", "practice", "code", ["code", "play"]], ["mock", "mockNav", "mic", ["mock"]], ["ref", "refNav", "sheet", ["ref"]]];
let now = null, token = 0, anchor = null;

function chrome(route) {
  const links = small => NAV.map(([p, k, ic, own]) => `<a href="${url(...(p ? [p] : []))}" ${own.includes(route) ? 'aria-current="page"' : ""}>${small ? icon(ic, 21) : ""}<span>${t(k)}</span></a>`).join("");
  const btn = (act, ic, k) => `<button class="bare" data-act="${act}" aria-label="${t(k)}" title="${t(k)}">${icon(ic)}</button>`;
  top.innerHTML = `<div class="hd"><button class="bare" id="menu" data-act="menu" aria-label="${t("menu")}" aria-expanded="false">${icon("menu")}</button><a class="brand" href="${url()}"><svg viewBox="0 0 20 20" width="22" height="22" aria-hidden="true"><path class="l1" d="M1 1h18v5H1z"/><path class="l2" d="M1 6h18v3.500H1z"/><path class="l3" d="M1 9.500h18v5H1z"/><path class="l4" d="M1 14.500h18V19H1z"/></svg>${t("brand")}</a><nav aria-label="${t("mainNav")}">${links()}</nav>
    <button class="seek" data-act="find" aria-label="${t("find")}">${icon("search", 18)}<span>${t("findBtn")}</span><kbd>Ctrl K</kbd></button>
    <div class="sw" role="group" aria-label="Language">${["vi", "en"].map(l => `<button data-act="lang" data-l="${l}" aria-pressed="${lang() === l}" lang="${l}">${l.toUpperCase()}</button>`).join("")}</div>${btn("theme", "theme", "theme")}${btn("set", "sliders", "setH")}</div><i id="bar"></i>`;
  tabs.setAttribute("aria-label", t("mainNav")); tabs.innerHTML = links(true);
}
const drawer = on => { document.body.classList.toggle("side-open", on); $("#menu")?.setAttribute("aria-expanded", on); };

/* ── Thao tác chung, dùng thuộc tính data-act ── */
const acts = {
  ...Block.acts, ...Ask.acts, ...Lesson.acts, find: Find.open, set: Prefs.open, theme: Prefs.flip,
  menu: () => drawer(!document.body.classList.contains("side-open")),
  lang: b => { const h = location.hash.replace(/^#\/(vi|en)/, "") || "/"; anchor = spot(); location.hash = "#/" + b.dataset.l + h; },
};
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (b && acts[b.dataset.act]) return acts[b.dataset.act](b);
  if (document.body.classList.contains("side-open") && !e.target.closest("#side summary")) drawer(false);
});
document.addEventListener("keydown", e => { if (e.key === "Escape") drawer(false); });

// Đổi ngôn ngữ mà vẫn ở đúng chỗ đang đọc: tiêu đề, code, hình và câu hỏi có số lượng bằng nhau ở hai ngôn ngữ nên dùng làm mốc được
const marksOf = () => $$("article h1, article section > h2, article section > h3, article section > .code, article section > .dia, article section > .q");
const spot = () => { if (scrollY < 80) return null; const m = marksOf(), i = m.findLastIndex(e => e.getBoundingClientRect().top <= 120); return i < 0 ? null : { i, y: m[i].getBoundingClientRect().top, open: $$(".q[open]").map(q => q.id), dual: $("[data-act=dual]")?.getAttribute("aria-pressed") === "true" }; };
function restore() {
  anchor.open.forEach(id => { const q = document.getElementById(id); if (q) q.open = true; }); if (anchor.dual) acts.dual($("[data-act=dual]"));
  const e = marksOf()[anchor.i]; if (e) scrollTo(0, scrollY + e.getBoundingClientRect().top - anchor.y); anchor = null;
}

async function render() {
  const me = ++token, [l, name = "", a, b] = location.hash.replace(/^#\/?/, "").split("/");
  if (name === "me") return location.replace(`#/${l}/`);      // địa chỉ cũ của trang Tiến độ
  if (l !== "vi" && l !== "en") return location.replace("#/" + load("cpp-lang", "vi"));
  const [page, cls] = PAGES[name] || PAGES[""], moved = now !== null;
  setLang(l); save("cpp-lang", l); now?.leave?.(); Tutor.close(); Find.close(); Prefs.close(); drawer(false); Block.clear(); chrome(PAGES[name] ? name : ""); now = page;
  let html;
  try { html = await page.page(a, b); } catch (e) { console.warn(e); html = `<h1>${t("oops")}</h1><p>${t("loadErr")}</p>`; }
  if (me !== token) return;
  document.body.classList.toggle("has-side", name === "l"); if (name !== "l") $("#side").innerHTML = "";
  app.innerHTML = html; app.className = name === "code" && b ? "wide" : cls;
  document.title = ($("h1", app)?.textContent || "C++") + " · " + t("brand");
  page.mount?.(a, b);
  await Block.diagrams(app).catch(e => console.warn(e));
  if (me !== token) return;
  if (anchor) return restore();
  const to = (name === "l" || name === "ref") && document.getElementById(name === "l" ? b : a);
  if (to) { if (to.matches("details")) to.open = true; to.scrollIntoView(); } else scrollTo(0, 0);
  if (moved && !app.contains(document.activeElement)) app.focus({ preventScroll: true });
}
addEventListener("hashchange", render);
render();
// Học ở tab khác thì vẽ lại, trừ khi đang làm dở
St.onChange(() => { const [, , , a, b] = location.hash.split("/"), r = now?.redraw; if (r === true || r?.(a, b) === true) render(); });
Prefs.start();
