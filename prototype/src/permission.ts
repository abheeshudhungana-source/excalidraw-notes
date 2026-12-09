const r = document.getElementById("r")!;
const ask = async () => { try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); r.textContent = "granted"; } catch (e) { r.textContent = "error: " + (e as Error).name; } };
document.getElementById("b")!.onclick = ask; (window as any).__ask = ask;
