// Tiến độ học: lưu ngay trong trình duyệt sau mỗi việc bạn làm
import { load, save } from "./util.js";

const PK = "cpp-prep", VK = "cpp-vault";
/* q: {câu: 1 chắc | 0 cần ôn}, qt: lúc đánh dấu; g: {câu: các lần AI chấm [{t, s, m}]}; read: {bài: {t, v}};
   ex: {bài code: {src, t, ok, n lần nộp, h gợi ý đã xem, s đã xem lời giải, an phân tích}};
   c: thẻ nhớ {câu: {b: hộp 0-6, t: lần ôn cuối, f: ngày gặp lần đầu}}; at: {bài: mục đang đọc}; note: {bài: {t, s}};
   asks: câu đã hỏi AI; hist: các buổi phỏng vấn; days: {ngày: số việc}; plan: nhận xét gần nhất của AI */
const obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};
const arr = v => Array.isArray(v) ? v : [];
const num = (v, lo = 0, hi = 9e15) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0; };
const str = (v, n = 4000) => typeof v === "string" ? v.slice(0, n) : "";
const okId = k => /^[\w-]{1,60}$/.test(k) && k !== "__proto__";
const map = (v, f) => Object.fromEntries(Object.entries(obj(v)).filter(([k]) => okId(k)).map(([k, x]) => [k, f(x)]).filter(([, x]) => x !== null));
const deep = (v, d = 0) => typeof v === "string" ? v.slice(0, 4000) : typeof v === "number" || typeof v === "boolean" ? v : d > 4 ? null : Array.isArray(v) ? v.slice(0, 20).map(x => deep(x, d + 1)) : v ? map(v, x => deep(x, d + 1)) : null;
const pickT = (v, n) => arr(v).filter(x => num(obj(x).t)).sort((a, b) => b.t - a.t).slice(0, n);
// Dữ liệu cũ hoặc bị sửa tay không đáng tin: chỉ giữ lại đúng các trường, đúng kiểu
export function clean(o) {
  o = obj(o);
  return {
    q: map(o.q, v => v === 1 || v === 0 ? v : null), qt: map(o.qt, v => num(v)),
    ex: map(o.ex, x => ({ ...(typeof obj(x).src === "string" ? { src: x.src.slice(0, 40000) } : {}), t: num(obj(x).t), ok: !!obj(x).ok, n: num(obj(x).n), h: num(obj(x).h), s: !!obj(x).s,
      ...(obj(x).an ? { an: { idea: str(x.an.idea), why: str(x.an.why), time: str(x.an.time), space: str(x.an.space), t: num(x.an.t), ...(x.an.r ? { r: deep(x.an.r) } : {}) } } : {}) })),
    g: map(o.g, v => pickT(v, 5).map(x => ({ t: num(x.t), s: num(x.s, 0, 10), m: arr(x.m).slice(0, 4).map(y => str(y, 300)) }))),
    read: map(o.read, x => ({ t: num(obj(x).t), v: obj(x).v ? 1 : 0 })), days: map(o.days, v => num(v)),
    c: map(o.c, x => num(obj(x).t) ? { b: Math.round(num(x.b, 0, 6)), t: num(x.t), f: num(x.f) || num(x.t) } : null),
    at: map(o.at, v => Math.round(num(v, 0, 60))), note: map(o.note, x => str(obj(x).s).trim() ? { t: num(x.t), s: str(x.s, 8000) } : null),
    asks: pickT(o.asks, 60).map(x => ({ t: num(x.t), topic: str(x.topic, 60), q: str(x.q, 200) })),
    hist: arr(o.hist).filter(x => num(obj(x).at)).slice(0, 100).map(x => ({ at: num(x.at), kind: str(x.kind, 20), level: str(x.level, 20), n: num(x.n), avg: x.avg == null ? null : num(x.avg, 0, 10), en: x.en == null ? null : num(x.en, 0, 10) })),
    plan: obj(o.plan).t ? { t: num(o.plan.t), sum: str(o.plan.sum), redo: arr(o.plan.redo).slice(0, 5).map(x => ({ topic: str(obj(x).topic, 60), part: num(obj(x).part, 0, 20), why: str(obj(x).why), ids: arr(obj(x).ids).slice(0, 5).map(y => str(y, 60)).filter(okId) })), next: arr(o.plan.next).slice(0, 5).map(x => str(x)) } : null,
    last: okId(str(o.last, 60)) ? o.last : null, lastT: num(o.lastT),
  };
}
const union = (a, b, key, n) => [...new Map([...b, ...a].map(x => [x[key], x])).values()].sort((x, y) => y[key] - x[key]).slice(0, n);
const both = (a, b, f) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(k => [k, f(a[k], b[k], k)]).filter(([, v]) => v !== undefined));
const newer = (x, y) => !x ? y : !y ? x : y.t > x.t ? y : x;
// Gộp hai bản khi mở nhiều tab: từng mục lấy bản mới hơn
export function merge(a, b) {
  return {
    q: both(a.q, b.q, (x, y, k) => { const p = a.qt[k] || 0, r = b.qt[k] || 0; return p > r ? x : r > p ? y : x ?? y; }), qt: both(a.qt, b.qt, (x, y) => Math.max(x || 0, y || 0)),
    ex: both(a.ex, b.ex, (x, y) => { if (!x || !y) return x || y; const w = newer(x, y), l = w === x ? y : x, an = newer(x.an, y.an), src = w.src ?? l.src; return { ...(src === undefined ? {} : { src }), t: w.t, ok: x.ok || y.ok, n: Math.max(x.n, y.n), h: Math.max(x.h, y.h), s: x.s || y.s, ...(an ? { an } : {}) }; }),
    g: both(a.g, b.g, (x, y) => union(x || [], y || [], "t", 5)), read: both(a.read, b.read, newer), days: both(a.days, b.days, (x, y) => Math.max(x || 0, y || 0)),
    c: both(a.c, b.c, (x, y) => x && y ? { ...newer(x, y), f: Math.min(x.f, y.f) } : x || y), note: both(a.note, b.note, newer), at: b.lastT > a.lastT ? { ...a.at, ...b.at } : { ...b.at, ...a.at },
    asks: union(a.asks, b.asks, "t", 60), hist: union(a.hist, b.hist, "at", 100), plan: newer(a.plan, b.plan) || null,
    ...(b.lastT > a.lastT ? { last: b.last, lastT: b.lastT } : { last: a.last ?? b.last, lastT: a.lastT }),
  };
}
const canon = o => JSON.stringify(o, (k, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x < y ? -1 : 1)) : v);

/* ── Bản đang dùng ── */
export const P = (() => { const o = obj(load(PK, {})); return clean({ ...o, hist: o.hist || load("cpp-hist", []) }); })();   // bản cũ để lịch sử ở khóa riêng
// Câu đã đánh dấu từ trước khi có thẻ nhớ cũng được xếp vào hộp
for (const [id, v] of Object.entries(P.q)) P.c[id] ??= { b: v ? 2 : 0, t: P.qt[id] || Date.now(), f: P.qt[id] || Date.now() };
const heard = new Set();
export const onChange = f => heard.add(f);
const put = o => { for (const k of Object.keys(o)) P[k] = o[k]; };
export const keep = () => save(PK, P);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
let asked = false;      // xin trình duyệt đừng tự dọn tiến độ khi máy đầy
const did = () => { P.days[today()] = (P.days[today()] || 0) + 1; keep(); if (!asked) { asked = true; navigator.storage?.persist?.().catch(() => {}); } };
export const daysIn = n => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }).filter(k => P.days[k]).length;
/* ── Thẻ nhớ: câu nhớ rõ thì lên hộp sau và lâu gặp lại hơn, câu quên thì về hộp đầu ── */
export const STEP = [0, 1, 3, 7, 14, 30, 60];      // số ngày chờ của từng hộp
const midnight = ms => new Date(ms).setHours(0, 0, 0, 0);
export const daysAgo = ms => Math.round((midnight(Date.now()) - midnight(ms)) / 864e5);
export const dueIn = c => STEP[c.b] - daysAgo(c.t);      // <= 0: tới lúc ôn
const box = (id, b) => { const now = Date.now(); P.c[id] = { b, t: now, f: P.c[id]?.f || now }; };
// Hộp tiếp theo khi chọn 0: chưa nhớ, 1: tạm được, 2: nhớ rõ
export const nextBox = (id, v) => { const c = P.c[id]; return v === 0 ? 0 : v === 1 ? 1 : c ? Math.min(6, c.b + 1) : 2; };
const markQ = (id, v) => { if (v === null) delete P.q[id]; else P.q[id] = v; P.qt[id] = Date.now(); };
export const rate = (id, v) => { box(id, nextBox(id, v)); markQ(id, [0, null, 1][v]); did(); };
export const setQ = (id, v) => { markQ(id, v); if (v === 0) box(id, 0); else if (v === 1) box(id, Math.max(2, P.c[id]?.b || 0)); did(); };
// Điểm dưới 6 thì đưa vào danh sách cần ôn, từ 8 trở lên coi là chắc
export const scored = (id, n) => { const cur = P.q[id]; if (n < 6) { if (cur !== 0) setQ(id, 0); } else if (n >= 8) { if (cur !== 1) setQ(id, 1); } else if (cur === 0) setQ(id, null); };
export const addGrade = (id, r) => { P.g[id] = [{ t: Date.now(), s: r.score, m: (r.missing || []).concat((r.wrong || []).map(w => w.fix)).slice(0, 4).map(x => str(x, 300)) }, ...(P.g[id] || [])].slice(0, 5); scored(id, r.score); did(); };
export const setEx = (id, v, count) => { P.ex[id] = { t: 0, ok: false, n: 0, h: 0, s: false, ...P.ex[id], ...v }; if ("src" in v) P.ex[id].t = Date.now(); count ? did() : keep(); };
export const setRead = (id, v) => { P.read[id] = { t: Date.now(), v }; did(); };
// Đã mở bài và ở lại một lúc: tính là đang học
export const start = id => { if (!P.read[id]) setRead(id, 0); };
export const setLast = id => { P.last = id; P.lastT = Date.now(); keep(); };
// Mục đang đọc dở trong bài, và ghi chú riêng của bài
export const setAt = (id, k) => { if (P.at[id] !== k) { P.at[id] = k; keep(); } };
export const setNote = (id, s) => { if (s.trim()) P.note[id] = { t: Date.now(), s: str(s, 8000) }; else delete P.note[id]; keep(); };
export const addAsk = (topic, q) => { P.asks = [{ t: Date.now(), topic: topic || "", q: q.slice(0, 200) }, ...P.asks].slice(0, 60); did(); };
export const addHist = h => { P.hist = [h, ...P.hist].slice(0, 100); did(); };
export const setPlan = p => { P.plan = clean({ plan: { t: Date.now(), ...p } }).plan; keep(); };
const take = o => { const before = canon(P); put(merge(P, clean(o))); const changed = canon(P) !== before; if (changed) save(PK, P); return changed; };
addEventListener("storage", e => { if (e.key === PK && e.newValue) try { if (take(JSON.parse(e.newValue))) heard.forEach(f => f()); } catch {} });

/* ── Mã code: mở vault.json, file đã mã hóa chứa DeepSeek key ──
   vault.json nằm công khai nên mã phải do máy sinh ngẫu nhiên (125 bit), không cho tự đặt mã ngắn dễ dò. */
export class LinkError extends Error { constructor(kind) { super(kind); this.kind = kind; } }   // code | novault | link
const AZ = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ", ITER = 600000;
const b64 = u => { let s = ""; for (const c of u) s += String.fromCharCode(c); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const flat = s => s.toUpperCase().replace(/[^0-9A-Z]/g, "");
async function lock(secret, salt, use) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITER }, k, { name: "AES-GCM", length: 256 }, false, [use]);
}
export async function seal(key) {
  const code = [...crypto.getRandomValues(new Uint8Array(25))].map(x => AZ[x % 32]).join("").replace(/.{5}(?=.)/g, "$&-"), salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const box = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await lock(flat(code), salt, "encrypt"), new TextEncoder().encode(JSON.stringify({ key })));
  return { code, file: JSON.stringify({ v: 1, salt: b64(salt), iv: b64(iv), box: b64(new Uint8Array(box)) }) };
}
async function decrypt(file, code) {
  try {
    const f = JSON.parse(file), out = await crypto.subtle.decrypt({ name: "AES-GCM", iv: un64(f.iv) }, await lock(flat(code), un64(f.salt), "decrypt"), un64(f.box));
    return JSON.parse(new TextDecoder().decode(out));
  } catch { throw new LinkError("code"); }
}
export const isCode = s => { const f = flat(s); return f.length === 25 && [...f].every(c => AZ.includes(c)); };
let vault = (() => { try { return obj(JSON.parse(sessionStorage.getItem(VK) || localStorage.getItem(VK))); } catch { return {}; } })();
try { localStorage.removeItem("cpp-pass"); sessionStorage.removeItem("cpp-pass"); } catch {}      // mật khẩu của bản cũ, không dùng nữa
export const vaultKey = () => str(vault.key);
export function open(key, remember) {      // key rỗng: quên mã code
  vault = key ? { key: str(key) } : {};
  try { sessionStorage.removeItem(VK); localStorage.removeItem(VK); if (key) (remember ? localStorage : sessionStorage).setItem(VK, JSON.stringify(vault)); } catch {}
}
export async function connect(code, remember) {
  let r;
  try { r = await fetch("vault.json", { cache: "no-cache" }); } catch { throw new LinkError("link"); }
  if (!r.ok) throw new LinkError(r.status === 404 ? "novault" : "link");
  const d = await decrypt(await r.text(), code); if (!str(d.key)) throw new LinkError("novault");
  open(d.key, remember);
}
