// Trang #/vi/setup, chỉ dành cho chủ trang: mã hóa DeepSeek key thành vault.json
import { esc } from "./util.js";
import { t } from "./i18n.js";
import * as St from "./store.js";
import { UPLOAD } from "./config.js";

const $ = s => document.querySelector(s);
let sealed = null;
const body = () => sealed ? `<div class="call"><b>${t("ownCode")}</b><p class="codeout">${esc(sealed.code)}</p><p>${t("ownKeep")}</p></div><ol><li><button data-own="down">${t("ownDown")}</button></li><li>${t("ownUp")} <a href="${UPLOAD}" target="_blank" rel="noopener">${t("ownUpLink")}</a></li><li>${t("ownWait")}</li></ol>`
  : `<p>${t("ownSub")}</p><div class="keybox"><label class="fld">${t("ownKey")}<input type="password" class="keyin" id="ok" autocomplete="off" placeholder="sk-…"></label><label class="ck"><input type="checkbox" id="okrem" checked> ${t("keyRemember")}</label><p class="bad" id="ownmsg" role="status"></p><div class="row"><button class="go" data-own="make">${t("ownMake")}</button></div></div>`;
export const page = async () => { sealed = null; return `<h1>${t("ownH")}</h1><div id="own">${body()}</div>`; };
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-own]"); if (!b) return;
  if (b.dataset.own === "down") {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([sealed.file], { type: "application/json" })); a.download = "vault.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return;
  }
  const key = $("#ok").value.trim(), rem = $("#okrem").checked; if (!/^sk-/.test(key)) { $("#ownmsg").textContent = t("ownNone"); return $("#ok").focus(); }
  b.disabled = true; $("#ownmsg").textContent = t("lkOpening");
  try { sealed = await St.seal(key); St.open(key, rem); if ($("#own")) $("#own").innerHTML = body(); } catch { b.disabled = false; $("#ownmsg").textContent = t("lk_link"); }
});
