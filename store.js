// Tiến độ học: lưu trên máy, gộp giữa các máy, và đồng bộ vào một repo GitHub private của chủ trang
import { load, save } from "./util.js";

const PK = "cpp-prep", VK = "cpp-vault", WK = "cpp-pass", FILE = "progress.json";
/* q: {câu: 1 chắc | 0 cần ôn}, qt: lúc đánh dấu; g: {câu: các lần AI chấm [{t, s, m}]}; read: {bài: {t, v}};
   ex: {bài code: {src, t, ok, n lần nộp, h gợi ý đã xem, s đã xem lời giải, an phân tích}};
   asks: câu đã hỏi AI; hist: các buổi phỏng vấn; days: {ngày: số việc}; plan: nhận xét gần nhất của AI */
const obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};
const arr = v => Array.isArray(v) ? v : [];
const num = (v, lo = 0, hi = 9e15) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0; };
const str = (v, n = 4000) => typeof v === "string" ? v.slice(0, n) : "";
const okId = k => /^[\w-]{1,60}$/.test(k) && k !== "__proto__";
const map = (v, f) => Object.fromEntries(Object.entries(obj(v)).filter(([k]) => okId(k)).map(([k, x]) => [k, f(x)]).filter(([, x]) => x !== null));
const deep = (v, d = 0) => typeof v === "string" ? v.slice(0, 4000) : typeof v === "number" || typeof v === "boolean" ? v : d > 4 ? null : Array.isArray(v) ? v.slice(0, 20).map(x => deep(x, d + 1)) : v ? map(v, x => deep(x, d + 1)) : null;
const pickT = (v, n) => arr(v).filter(x => num(obj(x).t)).sort((a, b) => b.t - a.t).slice(0, n);
// Dữ liệu từ file hoặc từ mạng không đáng tin: chỉ giữ lại đúng các trường, đúng kiểu
export function clean(o) {
  o = obj(o);
  return {
    q: map(o.q, v => v === 1 || v === 0 ? v : null), qt: map(o.qt, v => num(v)),
    ex: map(o.ex, x => ({ ...(typeof obj(x).src === "string" ? { src: x.src.slice(0, 40000) } : {}), t: num(obj(x).t), ok: !!obj(x).ok, n: num(obj(x).n), h: num(obj(x).h), s: !!obj(x).s,
      ...(obj(x).an ? { an: { idea: str(x.an.idea), why: str(x.an.why), time: str(x.an.time), space: str(x.an.space), t: num(x.an.t), ...(x.an.r ? { r: deep(x.an.r) } : {}) } } : {}) })),
    g: map(o.g, v => pickT(v, 5).map(x => ({ t: num(x.t), s: num(x.s, 0, 10), m: arr(x.m).slice(0, 4).map(y => str(y, 300)) }))),
    read: map(o.read, x => ({ t: num(obj(x).t), v: obj(x).v ? 1 : 0 })), days: map(o.days, v => num(v)),
    asks: pickT(o.asks, 60).map(x => ({ t: num(x.t), topic: str(x.topic, 60), q: str(x.q, 200) })),
    hist: arr(o.hist).filter(x => num(obj(x).at)).slice(0, 100).map(x => ({ at: num(x.at), kind: str(x.kind, 20), level: str(x.level, 20), n: num(x.n), avg: x.avg == null ? null : num(x.avg, 0, 10), en: x.en == null ? null : num(x.en, 0, 10) })),
    plan: obj(o.plan).t ? { t: num(o.plan.t), sum: str(o.plan.sum), redo: arr(o.plan.redo).slice(0, 5).map(x => ({ topic: str(obj(x).topic, 60), part: num(obj(x).part, 0, 4), why: str(obj(x).why), ids: arr(obj(x).ids).slice(0, 5).map(y => str(y, 60)).filter(okId) })), next: arr(o.plan.next).slice(0, 5).map(x => str(x)) } : null,
    last: okId(str(o.last, 60)) ? o.last : null, lastT: num(o.lastT),
  };
}
const union = (a, b, key, n) => [...new Map([...b, ...a].map(x => [x[key], x])).values()].sort((x, y) => y[key] - x[key]).slice(0, n);
const both = (a, b, f) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(k => [k, f(a[k], b[k], k)]).filter(([, v]) => v !== undefined));
const newer = (x, y) => !x ? y : !y ? x : y.t > x.t ? y : x;
// Gộp hai bản: từng mục lấy bản mới hơn, nên học ở máy nào cũng không mất
export function merge(a, b) {
  return {
    q: both(a.q, b.q, (x, y, k) => { const p = a.qt[k] || 0, r = b.qt[k] || 0; return p > r ? x : r > p ? y : x ?? y; }), qt: both(a.qt, b.qt, (x, y) => Math.max(x || 0, y || 0)),
    ex: both(a.ex, b.ex, (x, y) => { if (!x || !y) return x || y; const w = newer(x, y), l = w === x ? y : x, an = newer(x.an, y.an), src = w.src ?? l.src; return { ...(src === undefined ? {} : { src }), t: w.t, ok: x.ok || y.ok, n: Math.max(x.n, y.n), h: Math.max(x.h, y.h), s: x.s || y.s, ...(an ? { an } : {}) }; }),
    g: both(a.g, b.g, (x, y) => union(x || [], y || [], "t", 5)), read: both(a.read, b.read, newer), days: both(a.days, b.days, (x, y) => Math.max(x || 0, y || 0)),
    asks: union(a.asks, b.asks, "t", 60), hist: union(a.hist, b.hist, "at", 100), plan: newer(a.plan, b.plan) || null,
    ...(b.lastT > a.lastT ? { last: b.last, lastT: b.lastT } : { last: a.last ?? b.last, lastT: a.lastT }),
  };
}
const canon = o => JSON.stringify(o, (k, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x < y ? -1 : 1)) : v);

/* ── Bản đang dùng ── */
export const P = (() => { const o = obj(load(PK, {})); return clean({ ...o, hist: o.hist || load("cpp-hist", []) }); })();   // bản cũ để lịch sử ở khóa riêng
let dirty = false, timer = 0, lastPush = 0, busy = null, sha = null;
export const state = { at: 0, err: "", file: "" };      // file: same | ahead | none | wrong | err, so với progress.json trên web
const heard = new Set();
export const onChange = f => heard.add(f);
const tell = changed => heard.forEach(f => f(changed));
const put = o => { for (const k of Object.keys(o)) P[k] = o[k]; };
export function keep() {
  save(PK, P); dirty = true; if (state.file === "same") state.file = "ahead";
  if (linked()) { clearTimeout(timer); timer = setTimeout(sync, Math.max(8000, lastPush + 60000 - Date.now())); }
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
let asked = false;      // xin trình duyệt đừng tự dọn tiến độ khi máy đầy
const did = () => { P.days[today()] = (P.days[today()] || 0) + 1; keep(); if (!asked) { asked = true; navigator.storage?.persist?.().catch(() => {}); } };
export const daysIn = n => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }).filter(k => P.days[k]).length;
export const setQ = (id, v) => { if (v === null) delete P.q[id]; else P.q[id] = v; P.qt[id] = Date.now(); did(); };
// Điểm dưới 6 thì đưa vào danh sách cần ôn, từ 8 trở lên coi là chắc
export const scored = (id, n) => { const cur = P.q[id]; if (n < 6) { if (cur !== 0) setQ(id, 0); } else if (n >= 8) { if (cur !== 1) setQ(id, 1); } else if (cur === 0) setQ(id, null); };
export const addGrade = (id, r) => { P.g[id] = [{ t: Date.now(), s: r.score, m: (r.missing || []).concat((r.wrong || []).map(w => w.fix)).slice(0, 4).map(x => str(x, 300)) }, ...(P.g[id] || [])].slice(0, 5); scored(id, r.score); did(); };
export const setEx = (id, v, count) => { P.ex[id] = { t: 0, ok: false, n: 0, h: 0, s: false, ...P.ex[id], ...v }; if ("src" in v) P.ex[id].t = Date.now(); count ? did() : keep(); };
export const setRead = (id, v) => { P.read[id] = { t: Date.now(), v }; did(); };
export const setLast = id => { P.last = id; P.lastT = Date.now(); keep(); };
export const addAsk = (topic, q) => { P.asks = [{ t: Date.now(), topic: topic || "", q: q.slice(0, 200) }, ...P.asks].slice(0, 60); did(); };
export const addHist = h => { P.hist = [h, ...P.hist].slice(0, 100); did(); };
export const setPlan = p => { P.plan = clean({ plan: { t: Date.now(), ...p } }).plan; keep(); };
const take = o => { const before = canon(P); put(merge(P, clean(o))); const changed = canon(P) !== before; if (changed) save(PK, P); return changed; };
addEventListener("storage", e => { if (e.key === PK && e.newValue) try { if (take(JSON.parse(e.newValue))) tell(true); } catch {} });

/* ── File JSON ── */
export const exportText = () => JSON.stringify({ app: "cpp-prep", saved: new Date().toISOString(), data: P }, null, 1);
export function importText(s) {
  const o = JSON.parse(s); if (obj(o).app !== "cpp-prep") throw new Error("format");
  take(o.data); keep(); tell(true);
}

/* ── Mã code: mở vault.json, file đã mã hóa chứa {key, token, repo} ──
   vault.json nằm công khai nên mã phải do máy sinh ngẫu nhiên (125 bit), không cho tự đặt mã ngắn dễ dò. */
export class LinkError extends Error { constructor(kind) { super(kind); this.kind = kind; } }   // code | novault | token | repo | public | big | link | slow
const AZ = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ", ITER = 600000;
const b64 = u => { let s = ""; for (const c of u) s += String.fromCharCode(c); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const flat = s => s.toUpperCase().replace(/[^0-9A-Z]/g, "");
async function lock(secret, salt, use) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITER }, k, { name: "AES-GCM", length: 256 }, false, [use]);
}
export async function seal(data) {
  const code = [...crypto.getRandomValues(new Uint8Array(25))].map(x => AZ[x % 32]).join("").replace(/.{5}(?=.)/g, "$&-");
  return { code, file: await encrypt(data, flat(code)) };
}
async function encrypt(data, secret) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const box = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await lock(secret, salt, "encrypt"), new TextEncoder().encode(JSON.stringify(data)));
  return JSON.stringify({ v: 1, salt: b64(salt), iv: b64(iv), box: b64(new Uint8Array(box)) });
}
async function decrypt(file, secret, kind) {
  try {
    const f = JSON.parse(file), out = await crypto.subtle.decrypt({ name: "AES-GCM", iv: un64(f.iv) }, await lock(secret, un64(f.salt), "decrypt"), un64(f.box));
    return JSON.parse(new TextDecoder().decode(out));
  } catch { throw new LinkError(kind); }
}
let vault = (() => { try { return obj(JSON.parse(sessionStorage.getItem(VK) || localStorage.getItem(VK))); } catch { return {}; } })();
export const vaultKey = () => str(vault.key), unlocked = () => !!(vault.key || vault.token), linked = () => !!(vault.token && vault.repo);
export async function open(data, remember) {
  vault = { key: str(data.key), token: str(data.token), repo: str(data.repo) };
  try { sessionStorage.removeItem(VK); localStorage.removeItem(VK); (remember ? localStorage : sessionStorage).setItem(VK, JSON.stringify(vault)); } catch {}
  dirty = true; tell(true); await sync();
}
export async function connect(code, remember) {
  let r;
  try { r = await fetch("vault.json", { cache: "no-cache" }); } catch { throw new LinkError("link"); }
  if (!r.ok) throw new LinkError(r.status === 404 ? "novault" : "link");
  await open(await decrypt(await r.text(), flat(code), "code"), remember);
}
export function disconnect(wipe) {
  vault = {}; sha = null; dirty = false; pass = ""; state.file = "";
  try { sessionStorage.removeItem(WK); localStorage.removeItem(WK); } catch {}
  clearTimeout(timer); state.at = 0; state.err = "";
  try { sessionStorage.removeItem(VK); localStorage.removeItem(VK); } catch {}
  if (wipe) { put(clean({})); save(PK, P); try { localStorage.removeItem("cpp-hist"); } catch {} }
  tell(true);
}

/* ── Mật khẩu: mở progress.json để ngay trong repo web, tự tải lên bằng tay ──
   Mật khẩu ngắn thì dò được, nên file này chỉ có tiến độ học. Không bao giờ để key hay token vào đây. */
let pass = (() => { try { return sessionStorage.getItem(WK) || localStorage.getItem(WK) || ""; } catch { return ""; } })();
export const hasPass = () => !!pass;
export const isCode = s => { const f = flat(s); return f.length === 25 && [...f].every(c => AZ.includes(c)); };
async function readFile(pw) {      // null: web chưa có file
  let r;
  try { r = await fetch(`${FILE}?${Date.now()}`, { cache: "no-store" }); } catch { throw new LinkError("link"); }
  if (r.status === 404) return null;
  if (!r.ok) throw new LinkError("link");
  return decrypt(await r.text(), pw, "pass");
}
function useFile(far) {
  const changed = take(far); state.file = canon(clean(P)) === canon(clean(far)) ? "same" : "ahead";
  if (changed && linked()) keep(); return changed;
}
// Trả về false nếu web chưa có progress.json; gọi lại với create để dùng mật khẩu này cho file đầu tiên
export async function login(pw, remember, create) {
  if (pw.length < 8) throw new LinkError("short");
  const far = await readFile(pw); if (!far && !create) return false;
  pass = pw; try { (remember ? localStorage : sessionStorage).setItem(WK, pw); } catch {}
  if (far) useFile(far); else state.file = "none";
  tell(true); return true;
}
export async function checkFile() {
  if (!pass) return; let changed = false;
  try { const far = await readFile(pass); if (far) changed = useFile(far); else state.file = "none"; } catch (e) { state.file = e.kind === "pass" ? "wrong" : "err"; }
  tell(changed);
}
export const fileText = () => encrypt(P, pass);

/* ── Đồng bộ: progress.json trong repo private, qua GitHub API ── */
async function gh(path, { method = "GET", body, keepalive, v = vault } = {}) {
  let r;
  try { r = await fetch("https://api.github.com/repos/" + v.repo + path, { method, body, keepalive, cache: "no-store", signal: AbortSignal.timeout(20000), headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + v.token } }); }
  catch (e) { throw new LinkError(e.name === "TimeoutError" || e.name === "AbortError" ? "slow" : "link"); }
  if (r.status === 401 || r.status === 403) throw new LinkError("token");
  return r;
}
// Dùng khi thiết lập: repo phải có thật, là private, và token phải ghi được
export async function checkRepo(repo, token) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new LinkError("repo");
  const v = { repo, token }, r = await gh("", { v });
  if (r.status === 404) throw new LinkError("repo");
  if (!r.ok) throw new LinkError("link");
  if (!(await r.json()).private) throw new LinkError("public");
  const w = await gh("/contents/setup-check.txt", { v }), old = w.ok ? (await w.json()).sha : undefined;
  const p = await gh("/contents/setup-check.txt", { v, method: "PUT", body: JSON.stringify({ message: "check", content: b64(new TextEncoder().encode("ok")), ...(old ? { sha: old } : {}) }) });
  if (!p.ok) throw new LinkError(p.status === 404 ? "token" : "link");
}
const payload = () => JSON.stringify({ message: "sync", content: b64(new TextEncoder().encode(JSON.stringify(P))), ...(sha ? { sha } : {}) });
// Tải bản trên GitHub, gộp với bản trên máy, rồi ghi lại nếu có gì mới
export function sync() {
  if (!linked()) return Promise.resolve();
  clearTimeout(timer);
  return busy ??= (async () => {
    let changed = false;
    try {
      for (let i = 0; ; i++) {
        const r = await gh("/contents/" + FILE); if (!r.ok && r.status !== 404) throw new LinkError("link");
        const f = r.ok ? await r.json() : null; if (!linked()) return;
        sha = f?.sha || null; dirty = false;
        let far = {}; if (f?.content) try { far = JSON.parse(new TextDecoder().decode(un64(f.content.replace(/\s/g, "")))); } catch {}
        changed = take(far) || changed;
        if (f && canon(clean(P)) === canon(clean(far))) break;
        const body = payload(); if (body.length > 1300000) throw new LinkError("big");      // GitHub chỉ trả nội dung file dưới 1 MB
        const w = await gh("/contents/" + FILE, { method: "PUT", body }); lastPush = Date.now();
        if ((w.status === 409 || w.status === 422) && i < 3) continue;      // máy khác vừa ghi: tải lại rồi gộp
        if (!w.ok) throw new LinkError(w.status === 404 ? "token" : "link");
        sha = (await w.json()).content?.sha || null; break;
      }
      state.at = Date.now(); state.err = "";
    } catch (e) { dirty = true; state.err = e.kind || "link"; }
    finally { busy = null; }
    tell(changed); if (dirty && !state.err) keep();
  })();
}
// Rời trang thì gửi ngay; nếu không kịp, bản trên máy vẫn còn và sẽ gộp ở lần mở sau
document.addEventListener("visibilitychange", () => {
  if (!linked() || busy) return;
  if (document.visibilityState === "hidden") {
    if (!dirty || !state.at) return;
    const body = payload(); dirty = false; clearTimeout(timer);
    gh("/contents/" + FILE, { method: "PUT", body, keepalive: body.length < 60000 }).then(async r => { if (r.ok) sha = (await r.json()).content?.sha || sha; else dirty = true; }).catch(() => dirty = true);
  } else if (dirty || Date.now() - state.at > 60000) sync();
});
