// Cài đặt: nền, cỡ chữ, key AI, tải bài để học khi mất mạng, phím tắt
import { load, save } from "./util.js";
import { t, lang } from "./i18n.js";
import { $, all, brief } from "./core.js";
import { icon } from "./icons.js";
import { keyPanel } from "./aiui.js";

export const BOX = "cpp-prep-1";      // trùng tên với kho trong sw.js
const root = document.documentElement, dlg = document.createElement("dialog"); dlg.id = "settings"; document.body.append(dlg);
const SIZE = [[15, "szS"], [16, "szM"], [17.5, "szL"], [19.5, "szX"]];
const seg = (k, cur, list) => `<div class="chips" role="group">${list.map(([v, s]) => `<button data-s="${k}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${t(s)}</button>`).join("")}</div>`;
export function theme(v) { if (v) root.dataset.theme = v; else delete root.dataset.theme; save("cpp-theme", v); }
export const flip = () => theme((root.dataset.theme || (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light")) === "dark" ? "light" : "dark");
const canSave = "caches" in window && "serviceWorker" in navigator;
function draw() {
  dlg.setAttribute("aria-label", t("setH"));
  dlg.innerHTML = `<div class="dl-h"><h2 tabindex="-1" autofocus>${t("setH")}</h2><button class="bare" data-x aria-label="${t("close")}">${icon("x")}</button></div><div class="dl-b">
    <h3>${t("setTheme")}</h3>${seg("theme", load("cpp-theme", "") || "", [["", "thAuto"], ["light", "thLight"], ["dark", "thDark"]])}
    <h3>${t("setSize")}</h3>${seg("size", load("cpp-size", 16), SIZE)}
    <h3>${t("setAi")}</h3>${keyPanel()}
    ${canSave ? `<h3>${t("setOff")}</h3><p class="dim">${t("offSub")}</p><div class="row"><button data-s="off">${t("offBtn")}</button><span id="offmsg" role="status">${load("cpp-off", 0) ? t("offHave") : ""}</span></div>` : ""}
    <h3>${t("setKeys")}</h3><dl class="kb">${[["Ctrl K", "kbFind"], ["Ctrl Enter", "kbRun"], ["Space, 1 2 3", "kbCard"], ["Esc", "kbEsc"]].map(([k, s]) => `<dt><kbd>${k}</kbd></dt><dd>${t(s)}</dd>`).join("")}</dl></div>`;
}
// Lưu sẵn mọi bài, hình và bài code của ngôn ngữ đang dùng vào máy
async function offline(b) {
  const msg = $("#offmsg"); b.disabled = true;
  try {
    const l = lang(), ids = (await all()).map(x => x.id), base = location.pathname, c = await caches.open(BOX);
    const md = await Promise.all(ids.map(id => fetch(`content/${l}/${id}.md`).then(r => r.text()))), dia = [...new Set(md.flatMap(s => [...s.matchAll(/^```diagram ([\w-]+)/gm)].map(m => `diagrams/${m[1]}.svg`)))];
    const urls = [...ids.flatMap(id => [`content/${l}/${id}.md`, `content/${l === "vi" ? "en" : "vi"}/${id}.md`, `exercises/${id}.txt`]), ...dia, `content/${l}/ref.md`, `content/search.${l}.json`, "content/topics.json", "content/index.json", "judge/harness.hpp"];
    let n = 0; const rest = [...urls], work = async () => { for (let u; u = rest.pop();) { await c.add(u); n++; msg.textContent = `${Math.round(n / urls.length * 100)}%`; } };
    await Promise.all([work(), work(), work(), work()]); await keepShell(c, base);
    save("cpp-off", Date.now()); msg.textContent = t("offDone");
  } catch (e) { console.warn(e); msg.textContent = t("offErr"); }
  b.disabled = false;
}
// Khung trang: những file trình duyệt vừa tải khi mở trang
const keepShell = async (c, base) => c.addAll([...new Set([location.origin + base, ...performance.getEntriesByType("resource").map(e => e.name.split("#")[0]).filter(u => u.startsWith(location.origin + base) && !u.endsWith("vault.json"))])]);
export async function start() {
  if (!canSave || !/^(https:|http:\/\/(localhost|127\.))/.test(location.href)) return;
  const first = !navigator.serviceWorker.controller;
  try { await navigator.serviceWorker.register("sw.js"); if (first) await keepShell(await caches.open(BOX), location.pathname); } catch (e) { console.warn(e); }
}
export function open() { if (!dlg.open) { draw(); dlg.showModal(); } }
export const close = () => dlg.open && dlg.close();
document.addEventListener("ai-ready", () => dlg.open && draw());
dlg.addEventListener("click", e => {
  if (e.target === dlg || e.target.closest("[data-x]")) return close();
  const b = e.target.closest("[data-s]"); if (!b) return; const { s, v } = b.dataset;
  if (s === "off") return offline(b);
  if (s === "theme") theme(v); else { save("cpp-size", +v); root.style.fontSize = +v === 16 ? "" : v + "px"; }
  dlg.querySelectorAll(`[data-s="${s}"]`).forEach(x => x.setAttribute("aria-pressed", x === b));
});
