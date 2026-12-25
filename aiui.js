// Phần giao diện dùng chung cho mọi chỗ có AI: nhập key hoặc mã code, hiện chữ của AI, bảng nhận xét
import { esc, md, mdInline } from "./util.js";
import { t } from "./i18n.js";
import * as AI from "./ai.js";
import * as St from "./store.js";

const $ = (s, r = document) => r.querySelector(s);
// Chữ do AI viết: chỉ cho in đậm, nghiêng, danh sách và code; không cho link hay HTML
const noLink = s => String(s).replace(/\]\((?=https:|#\/)/g, "] (");
export const safeIn = s => mdInline(noLink(s));
export const safe = s => md(noLink(s).replace(/^#\s/gm, "## ").replace(/^```(\S*).*$/gm, (_, k) => "```" + (/^(cpp|c\+\+|c|cc)$/i.test(k) ? "cpp" : "")));
export const ul = a => `<ul>${a.map(x => `<li>${safeIn(x)}</li>`).join("")}</ul>`;
export const badge = v => { const n = +v || 0; return `<strong class="score ${n >= 7 ? "hi" : n >= 5 ? "mid" : "lo"}">${n}<small>/10</small></strong>`; };
export const errText = e => t(e?.kind === "key" && St.vaultKey() ? "ai_vkey" : "ai_" + (e?.kind || "server"));
export const linkText = e => t("lk_" + (e?.kind || "link"));
export const when = ms => new Date(ms).toLocaleString(document.documentElement.lang === "en" ? "en-GB" : "vi-VN", { dateStyle: "short", timeStyle: "short" });

export const keyPanel = () => `<div class="keybox">${St.vaultKey() ? `<p>${t("keyVault")}</p><div class="row"><button data-key="clear">${t("keyClear")}</button></div>`
  : AI.key() ? `<p>${t("keyHave")} ${t(AI.remembered() ? "keyKept" : "keyTab")}</p><div class="row"><button data-key="clear">${t("keyClear")}</button></div>`
  : `<label class="fld">${t("keyLabel")}<input type="password" class="keyin" autocomplete="off" spellcheck="false" placeholder="sk-…"></label><label class="ck"><input type="checkbox" class="keyrem"> ${t("keyRemember")}</label><p class="bad keymsg" role="status"></p><div class="row"><button class="go" data-key="save">${t("keySave")}</button><a href="https://platform.deepseek.com/api_keys" target="_blank" rel="noopener">${t("keyGet")}</a></div>`}<p class="dim small">${t("keyNote")}</p></div>`;
document.addEventListener("click", async ev => {
  const b = ev.target.closest("[data-key]"); if (!b) return;
  const box = b.closest(".keybox"), v = $(".keyin", box)?.value.trim(), rem = $(".keyrem", box)?.checked;
  if (b.dataset.key === "save") {
    if (!v) return $(".keyin", box).focus();
    if (/^sk-/.test(v)) AI.setKey(v, rem);
    else {
      b.disabled = true; $(".keymsg", box).textContent = t("lkOpening");
      try { if (!St.isCode(v)) throw { kind: "code" }; await St.connect(v, rem); } catch (e) { b.disabled = false; $(".keymsg", box).textContent = linkText(e); return; }
    }
  } else if (St.vaultKey()) St.open(""); else AI.setKey("");
  box.outerHTML = keyPanel();
  document.dispatchEvent(new CustomEvent("ai-ready"));
});

// Lỗi do key thì cho sửa key ngay tại chỗ
export const failHtml = e => `<p class="fail-box">${errText(e)}</p>${e?.kind === "key" && AI.ready() ? keyPanel() : ""}`;
export const canSay = "speechSynthesis" in window;
// talk: có nút nghe (chỉ trang phỏng vấn mới xử lý nút này)
export const reviewHtml = (r, en, talk) => `<div class="rv"><div class="rv-h">${badge(r.score)}<span>${t(r.score >= 7 ? "rvPass" : r.score >= 5 ? "rvNear" : "rvFail")}</span></div>
  ${r.right.length ? `<h4 class="g">${t("rvRight")}</h4>${ul(r.right)}` : ""}${r.missing.length ? `<h4 class="m">${t("rvMiss")}</h4>${ul(r.missing)}` : ""}
  ${r.wrong.length ? `<h4 class="b">${t("rvWrong")}</h4><ul>${r.wrong.map(w => `<li>${w.said ? `<q>${esc(w.said)}</q><br>` : ""}${safeIn(w.fix)}</li>`).join("")}</ul>` : ""}
  ${r.better ? `<h4>${t("rvBetter")}</h4><div class="better" lang="${en ? "en" : "vi"}">${safe(r.better)}${talk && canSay ? `<button data-m="sayb" data-l="${en ? "en" : "vi"}">${t("mkListen")}</button>` : ""}</div>` : ""}
  ${r.english ? `<h4>${t("rvEn")}${r.english.score === null ? "" : `: ${r.english.score}/10`}</h4>${r.english.fixes.length ? `<ul>${r.english.fixes.map(w => `<li>${w.said ? `<q>${esc(w.said)}</q><br>` : ""}<span lang="en">${esc(w.better)}</span></li>`).join("")}</ul>` : ""}${r.english.tip ? safe(r.english.tip) : ""}` : ""}</div>`;
export const analysisHtml = r => `<div class="rv"><div class="rv-h">${badge(r.score)}<span>${safeIn(r.lead || "")}</span></div>${r.idea ? `<h4>${t("anIdea")}</h4>${safe(r.idea)}` : ""}
  ${[["anTime", r.time], ["anSpace", r.space]].map(([k, x]) => x?.why ? `<h4 class="${x.ok ? "g" : "b"}">${t(k)}: ${t(x.ok ? "anOk" : "anNo")}</h4>${safe(x.why)}` : "").join("")}
  ${r.missing?.length ? `<h4 class="m">${t("rvMiss")}</h4>${ul(r.missing)}` : ""}${r.next ? `<h4>${t("anNext")}</h4>${safe(r.next)}` : ""}</div>`;
