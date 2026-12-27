export const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
// Bỏ dấu và chữ hoa để tìm "con tro" vẫn ra "con trỏ"; mỗi chữ vẫn là một ký tự nên vị trí không đổi
export const fold = s => String(s).normalize("NFC").replace(/[^\x00-\x7f]/g, c => c === "đ" || c === "Đ" ? "d" : c.normalize("NFD")[0]).toLowerCase();
export const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

const KW = "alignas alignof asm auto break case catch class concept const consteval constexpr constinit const_cast continue co_await co_return co_yield decltype default delete do dynamic_cast else enum explicit export extern false final for friend goto if inline mutable namespace new noexcept nullptr operator override private protected public register reinterpret_cast requires return sizeof static static_assert static_cast struct switch template this thread_local throw true try typedef typeid typename union using virtual volatile while";
const TY = "bool char char8_t char16_t char32_t double float int long short signed unsigned void wchar_t size_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t uintptr_t ptrdiff_t string vector unique_ptr shared_ptr weak_ptr array map set thread mutex atomic";
const kw = new Set(KW.split(" ")), ty = new Set(TY.split(" "));
export function cpp(src) {
  return src.replace(/(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])+')|(^[ \t]*#[ \t]*\w+)|(\b(?:0x[\da-fA-F']+|\d[\d'.]*(?:e[+-]?\d+)?)[uUlLfF]*\b)|(____)|([A-Za-z_]\w*)|([\s\S])/gm,
    (m, com, str, pre, num, blank, id) => {
      const c = com ? "c" : str ? "s" : pre ? "p" : num ? "n" : blank ? "b" : id ? (kw.has(id) ? "k" : ty.has(id) ? "t" : "") : "";
      return c ? `<span class="h${c}">${esc(m)}</span>` : esc(m);
    });
}
const inline = s => {
  const code = [];
  return esc(s.replace(/`([^`]+)`/g, (_, c) => `\u0001${code.push(c) - 1}\u0001`))
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\(((?:https:\/\/|#\/)[^)\s]+)\)/g, (_, a, u) => `<a href="${u}"${u[0] === "#" ? "" : ` target="_blank" rel="noopener"`}>${a}</a>`)
    .replace(/\u0001(\d+)\u0001/g, (_, i) => `<code>${esc(code[i])}</code>`);
};
// Khối code: ```cpp run bad asm flags=asan  |  ```output  |  ```diagram ten-hinh
let fence = null;
export const onFence = f => fence = f;
export function md(src) {
  const L = src.replace(/\r/g, "").split("\n"), out = [];
  let i = 0;
  const cell = r => r.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map(c => inline(c.trim().replace(/\\\|/g, "|")));
  const list = ind => {
    const ord = /^\s*\d+\./.test(L[i]), items = [];
    while (i < L.length) {
      const m = L[i].match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
      if (!m || m[1].length < ind) break;
      if (m[1].length > ind) { items[items.length - 1] += list(m[1].length); continue; }
      let s = m[3]; i++;
      while (i < L.length && /^\s+\S/.test(L[i]) && !/^\s*([-*]|\d+\.)\s/.test(L[i])) s += " " + L[i++].trim();
      items.push(inline(s));
    }
    return `<${ord ? "ol" : "ul"}>${items.map(x => `<li>${x}</li>`).join("")}</${ord ? "ol" : "ul"}>`;
  };
  while (i < L.length) {
    const l = L[i]; let m;
    if (!l.trim()) { i++; continue; }
    if (m = l.match(/^```(.*)$/)) {
      const b = []; i++;
      while (i < L.length && !L[i].startsWith("```")) b.push(L[i++]);
      i++; const info = m[1].trim();
      out.push(fence?.(info, b.join("\n")) ?? `<pre><code>${/^cpp/.test(info) ? cpp(b.join("\n")) : esc(b.join("\n"))}</code></pre>`);
    } else if (m = l.match(/^(#{2,4})\s+(.*)$/)) { out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); i++; }
    else if (/^>/.test(l)) {
      const b = []; while (i < L.length && /^>/.test(L[i])) b.push(L[i++].replace(/^>\s?/, ""));
      const k = b[0].match(/^\[!(\w+)\]\s*(.*)$/);
      out.push(k ? `<aside class="call ${k[1]}">${k[2] ? `<b>${inline(k[2])}</b>` : ""}${md(b.slice(1).join("\n"))}</aside>` : `<blockquote>${md(b.join("\n"))}</blockquote>`);
    } else if (/^\s*\|/.test(l) && /^\s*\|[\s:|-]+$/.test(L[i + 1] || "")) {
      const h = cell(l); i += 2; const rows = [];
      while (i < L.length && /^\s*\|/.test(L[i])) rows.push(cell(L[i++]));
      out.push(`<div class="scroll" tabindex="0"><table><thead><tr>${h.map(c => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
    } else if (/^\s*([-*]|\d+\.)\s+/.test(l)) out.push(list(l.match(/^\s*/)[0].length));
    else {
      const b = [l]; i++;
      while (i < L.length && L[i].trim() && !/^(```|#{2,4}\s|>|\s*\||\s*([-*]|\d+\.)\s)/.test(L[i])) b.push(L[i++]);
      out.push(`<p>${inline(b.join(" "))}</p>`);
    }
  }
  return out.join("\n");
}
export const mdInline = inline;

/* Bài học: "## 1. ..." là các phần; "### [id] [level] Câu hỏi" rồi @short @detail @follow @trap @key */
export function parseLesson(src) {
  const s = src.replace(/\r/g, ""), title = s.match(/^# (.+)$/m)[1], hook = (s.match(/^@hook (.+)$/m) || [])[1] || "";
  const parts = s.split(/^## /m).slice(1).map(p => { const n = p.indexOf("\n"); return { head: p.slice(0, n).trim(), body: p.slice(n + 1) }; });
  const questions = [];
  for (const p of parts) {
    if (!/^### \[/m.test(p.body)) continue;
    p.quiz = true; const bits = p.body.split(/^### /m); p.body = bits[0];
    for (const b of bits.slice(1)) {
      const h = b.match(/^\[([\w-]+)\] \[(\w+)\] (.+)$/m), q = { id: h[1], level: h[2], q: h[3], follow: [], key: [] };
      for (const f of b.slice(b.indexOf("\n") + 1).split(/^@/m).slice(1)) {
        const k = f.match(/^\w+/)[0], v = f.slice(k.length).trim();
        if (k === "follow") { const i = v.indexOf(" :: "); q.follow.push([v.slice(0, i).trim(), v.slice(i + 4).trim()]); }
        else if (k === "key") q.key = v.split("\n").map(x => x.replace(/^-\s*/, "").trim()).filter(Boolean);
        else q[k] = v;
      }
      questions.push(q);
    }
  }
  // Khuôn mới: Tổng quan, mỗi khái niệm một phần, rồi Kết hợp, câu hỏi, ôn nhanh
  const quiz = parts.findIndex(p => p.quiz);
  if (!/^\d/.test(parts[0].head)) parts.forEach((p, k) => p.kind = !k ? "intro" : k < quiz - 1 ? "one" : k === quiz - 1 ? "join" : "");
  return { title, hook, parts, questions };
}
/* Bài code: "=== id", các dòng "khóa: giá trị", rồi các khối "--- tên" */
export function parseExercises(src, topic) {
  return src.replace(/\r/g, "").split(/^=== /m).slice(1).map(b => {
    const [head, ...blocks] = b.split(/^--- /m), L = head.split("\n"), e = { id: L[0].trim(), topic };
    for (const l of L.slice(1)) { const m = l.match(/^([\w.]+):\s*(.*)$/); if (m) e[m[1]] = m[2].trim(); }
    for (const x of blocks) { const n = x.indexOf("\n"); e[x.slice(0, n).trim()] = x.slice(n + 1).replace(/\s+$/, ""); }
    e.level = +e.level; return e;
  });
}
