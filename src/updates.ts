// The document and its controlling worker may come from different releases
// when restoring a suspended PWA. Compare their IDs before reloading.
export async function watchUpdates() {
  const sw = navigator.serviceWorker;
  const build = document.documentElement.dataset.build;
  if (!sw || !build) return;
  let pending = false;
  let reloading = false;
  function apply() {
    if (!pending || reloading || document.hidden) return;
    if (document.querySelector('dialog[open], [data-update-blocked="true"]'))
      return;
    reloading = true;
    location.reload();
  }
  const identify = () => sw.controller?.postMessage("rosales:version");
  sw.addEventListener("message", (event) => {
    if (
      event.source !== sw.controller ||
      event.data?.type !== "rosales:version"
    )
      return;
    pending = event.data.version !== build;
    apply();
  });
  sw.addEventListener("controllerchange", identify);
  const registration = await sw.register("/sw.js", { updateViaCache: "none" });
  let checking = false;
  async function check() {
    if (document.hidden) return;
    identify();
    if (checking || !navigator.onLine || registration.installing) return;
    checking = true;
    try {
      await registration.update();
    } catch {
      // A temporary network failure must leave the last working release usable.
    } finally {
      checking = false;
    }
  }
  window.addEventListener("pageshow", check);
  window.addEventListener("online", check);
  window.addEventListener("focus", check);
  document.addEventListener("visibilitychange", check);
  window.setInterval(check, 60000);
  new MutationObserver(apply).observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["open", "data-update-blocked"],
  });
  await check();
}
