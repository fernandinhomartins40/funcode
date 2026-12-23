// Service worker do portal: página de "sem internet" e avisos. Nada de página com login fica em cache.
const VERSAO = "funcode-v1";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(["/offline"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((chaves) => Promise.all(chaves.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => caches.match("/offline")));
});

self.addEventListener("push", (e) => {
  let dados = {};
  try {
    dados = e.data ? e.data.json() : {};
  } catch {
    // Push sem corpo legível ainda vira aviso, com o texto padrão.
  }
  e.waitUntil(
    self.registration.showNotification(dados.titulo || "Fun Code", {
      body: dados.corpo || "Você tem um aviso novo.",
      icon: "/marca/icone.png",
      lang: "pt-BR",
      tag: dados.assunto || "funcode",
      data: { link: dados.link || "/app" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  let destino = new URL(e.notification.data?.link || "/app", self.location.origin);
  if (destino.origin !== self.location.origin) destino = new URL("/app", self.location.origin);
  e.waitUntil(self.clients.openWindow(destino.href));
});
