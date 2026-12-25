import { cpp, esc } from "./util.js";
const KEYS = ["Tab", "{", "}", "(", ")", "[", "]", ";", "<", ">", "&", "*", ":", "=", "\"", "'", "->", "::", "_", "!", "+", "-", "/", "%", "|", "#", "\\", "←", "→"];
const PAIR = { "{": "}", "(": ")", "[": "]" };
/* Ô viết code: textarea trong suốt nằm trên lớp chữ tô màu */
export function editor(box, { value, onInput, onRun, plain = false, label }) {
  box.classList.add("ed"); box.classList.toggle("plain", plain);
  box.innerHTML = `<div class="ed-scroll"><div class="ed-num" aria-hidden="true"></div><div class="ed-body"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-label="${esc(label)}"></textarea></div></div>
  <div class="ed-keys" role="toolbar">${KEYS.map(k => `<button type="button" tabindex="-1" data-k="${esc(k)}">${esc(k)}</button>`).join("")}</div>`;
  const ta = box.querySelector("textarea"), pre = box.querySelector("pre"), num = box.querySelector(".ed-num"), scroller = box.querySelector(".ed-scroll");
  let marks = new Set();
  const paint = () => {
    const v = ta.value, n = v.split("\n").length;
    pre.innerHTML = (plain ? esc(v) : cpp(v)) + "\n";
    num.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${marks.has(i + 1) ? "bad" : ""}">${i + 1}</i>`).join("");
  };
  const insert = (s, back = 0) => {
    ta.focus({ preventScroll: true });
    if (!document.execCommand("insertText", false, s)) { ta.setRangeText(s, ta.selectionStart, ta.selectionEnd, "end"); changed(); }
    if (back) ta.selectionStart = ta.selectionEnd = ta.selectionStart - back;
  };
  const changed = () => { marks.clear(); paint(); onInput?.(ta.value); };
  const press = k => {
    if (k === "Tab") insert("    ");
    else if (k === "←" || k === "→") { ta.focus({ preventScroll: true }); ta.selectionStart = ta.selectionEnd = Math.max(0, ta.selectionStart + (k === "→" ? 1 : -1)); }
    else insert(k);
  };
  ta.value = value; paint();
  ta.addEventListener("input", changed);
  ta.addEventListener("keydown", e => {
    const a = ta.selectionStart, v = ta.value;
    if (e.isComposing) return;
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onRun?.(); }
    else if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey) { e.preventDefault(); insert("    "); }
    else if (e.key === "Escape") ta.blur();
    else if (e.key === "Enter") {
      e.preventDefault();
      const line = v.slice(v.lastIndexOf("\n", a - 1) + 1, a), ind = line.match(/^\s*/)[0], open = /[{(\[]\s*$/.test(line), close = open && /^[ \t]*[})\]]/.test(v.slice(a));
      insert("\n" + ind + (open ? "    " : "") + (close ? "\n" + ind : ""), close ? ind.length + 1 : 0);
    } else if (!plain && PAIR[e.key] && a === ta.selectionEnd && /^(\s|$|[)\]};,])/.test(v.slice(a))) { e.preventDefault(); insert(e.key + PAIR[e.key], 1); }
    else if (!plain && /^[)\]}]$/.test(e.key) && v[a] === e.key && a === ta.selectionEnd) { e.preventDefault(); ta.selectionStart = ta.selectionEnd = a + 1; }
    else if (e.key === "}" && /^[ \t]+$/.test(v.slice(v.lastIndexOf("\n", a - 1) + 1, a))) {
      e.preventDefault(); const s = v.lastIndexOf("\n", a - 1) + 1; ta.selectionStart = Math.max(s, a - 4); insert("}");
    }
  });
  const keys = box.querySelector(".ed-keys");
  keys.addEventListener("pointerdown", e => { if (e.target.dataset.k) e.preventDefault(); }); // giữ bàn phím điện thoại không bị đóng
  keys.addEventListener("click", e => { if (e.target.dataset.k) press(e.target.dataset.k); });
  return {
    get value() { return ta.value; }, set value(v) { ta.value = v; changed(); },
    mark(lines) { marks = new Set(lines); paint(); },
    goto(n) {
      const s = ta.value.split("\n").slice(0, n - 1).join("\n").length + (n > 1 ? 1 : 0), e = ta.value.indexOf("\n", s);
      ta.focus({ preventScroll: true }); ta.setSelectionRange(s, e < 0 ? ta.value.length : e);
      const row = num.children[n - 1]; if (row) scroller.scrollTop = row.offsetTop - scroller.clientHeight / 2;
      box.scrollIntoView({ block: "nearest" });
    },
  };
}
