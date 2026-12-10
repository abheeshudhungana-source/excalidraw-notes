chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

// Dev auto-reload (unpacked installs only): every build writes build-id.txt,
// and the extension reloads itself when that file changes on disk.
const isDev = !("update_url" in chrome.runtime.getManifest());
if (isDev) {
  let current = null;
  const check = async () => {
    try {
      const id = (await (await fetch(chrome.runtime.getURL("build-id.txt"), { cache: "no-store" })).text()).trim();
      if (current === null) current = id;
      else if (id && id !== current) chrome.runtime.reload();
    } catch {}
  };
  check();
  setInterval(check, 2000);
}
