// Đọc được khi mất mạng: luôn hỏi mạng trước để thấy bản mới nhất, mạng hỏng hoặc quá chậm thì dùng bản đã lưu
const BOX = "cpp-prep-1", SLOW = 5000;
addEventListener("install", () => skipWaiting());
addEventListener("activate", e => e.waitUntil(clients.claim()));
addEventListener("fetch", e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== "GET" || u.origin !== location.origin || u.pathname.endsWith("/vault.json")) return;
  // File font không bao giờ đổi nội dung nên lấy luôn bản đã lưu
  if (u.pathname.endsWith(".woff2")) return e.respondWith(caches.match(req).then(old => old || fetch(req).then(r => keep(req, r))));
  // no-cache: hỏi server file có đổi không, để không lẫn file cũ với file mới sau mỗi lần cập nhật web
  const net = fetch(req.mode === "navigate" ? req.url : req, { cache: "no-cache" }), kept = net.then(r => keep(req, r));
  e.waitUntil(kept.catch(() => {}));
  e.respondWith((async () => {
    const old = await caches.match(req);
    return old ? Promise.race([net.catch(() => old), new Promise(ok => setTimeout(ok, SLOW, old))]) : net;
  })());
});
async function keep(req, r) { if (r.status === 200) { const copy = r.clone(); await (await caches.open(BOX)).put(req, copy); } return r; }
