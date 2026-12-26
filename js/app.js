/**
 * PhotoTag Widget Studio — Main Entry Point, UI Wiring, Presets & URL Sync
 */
import { quantizeCanvas, pack2BitImage } from "./eink-engine.js";
import { PhotoTagBleManager } from "./ble-manager.js";
import { renderActiveWidget } from "./widgets/index.js";
import { drawSelectionOverlay } from "./widgets/photo.js";
import { initCanvasGestures } from "./canvas-gestures.js";

const rawCanvas = document.createElement("canvas");
rawCanvas.width = 200;
rawCanvas.height = 200;
const rawCtx = rawCanvas.getContext("2d", { willReadFrequently: true });

const previewCanvas = document.getElementById("previewCanvas");
const previewCtx = previewCanvas.getContext("2d", { willReadFrequently: true });

const state = {
  activeTemplate: "tasks",
  iceDisplayMode: "qr",      // "qr" | "text"
  photoSourceMode: "calib",  // "calib" | "upload"
  uploadedImg: null,
  imgOffsetX: 0,
  imgOffsetY: 0,
  imgTextX: 100,
  imgTextY: 182,
  lastTextBox: null,
  lastPhotoBox: null,
  currentIndices: new Uint8Array(200 * 200)
};

function logBle(msg) {
  const box = document.getElementById("logBox");
  const ts = new Date().toLocaleTimeString("en-GB", { hour12: false });
  box.textContent += `\n[${ts}] ${msg}`;
  box.scrollTop = box.scrollHeight;
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove("show"), 2600);
}

const bleManager = new PhotoTagBleManager({
  onLog: logBle,
  onToast: showToast,
  onStatusChange(connected, devName) {
    const pill = document.getElementById("bleStatusPill");
    const txt = document.getElementById("bleStatusText");
    const btn = document.getElementById("connectBtn");
    if (connected) {
      pill.classList.add("connected");
      txt.textContent = devName || "PhotoTag Connected";
      btn.innerHTML = "<span>Connected ✓ (Tap to Reconnect)</span>";
    } else {
      pill.classList.remove("connected");
      txt.textContent = "Disconnected";
      btn.innerHTML = "<span>1. Wake Tag &amp; Connect BLE</span>";
    }
  },
  onFirmware(fw, encrypted) {
    const fwPill = document.getElementById("fwPill");
    fwPill.style.display = "inline-flex";
    if (encrypted) {
      fwPill.className = "pill warn";
      fwPill.textContent = `FW: ${fw} (Encrypted!)`;
    } else {
      fwPill.className = "pill connected";
      fwPill.textContent = `FW: ${fw} ✓`;
    }
  },
  onBattery(bat) {
    const batPill = document.getElementById("batPill");
    batPill.style.display = "inline-flex";
    batPill.textContent = `🔋 ${bat}%`;
  },
  onProgress({ active, pct, label }) {
    const progWrap = document.getElementById("progressWrap");
    const progBar = document.getElementById("progressBar");
    const progLabel = document.getElementById("progressLabel");
    const progPct = document.getElementById("progressPct");
    if (active) progWrap.classList.add("active");
    if (typeof pct === "number") {
      progBar.style.width = `${pct}%`;
      progPct.textContent = `${pct}%`;
    }
    if (label) progLabel.textContent = label;
  }
});

function updatePreviewDragState() {
  const canDrag = state.activeTemplate === "photo" && state.photoSourceMode === "upload" && !!state.uploadedImg;
  previewCanvas.classList.toggle("draggable", canDrag);
  const hint = document.getElementById("previewHint");
  if (hint) {
    hint.textContent = canDrag
      ? "Tap element to select • Drag to move • Pinch or scroll to zoom."
      : "Press the physical button on the PhotoTag to wake BLE before tapping Connect.";
  }
}

function renderCurrentWidget() {
  updatePreviewDragState();
  rawCtx.save();
  const useDither = renderActiveWidget(rawCtx, state);
  rawCtx.restore();

  const { indices, counts } = quantizeCanvas(rawCtx, previewCtx, useDither);
  state.currentIndices = indices;
  drawSelectionOverlay(previewCtx, state);

  document.getElementById("pctBlack").textContent = Math.round((counts[0] / 40000) * 100) + "%";
  document.getElementById("pctWhite").textContent = Math.round((counts[1] / 40000) * 100) + "%";
  document.getElementById("pctYellow").textContent = Math.round((counts[2] / 40000) * 100) + "%";
  document.getElementById("pctRed").textContent = Math.round((counts[3] / 40000) * 100) + "%";
}

function switchTemplate(tpl) {
  state.activeTemplate = tpl;
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tpl === tpl);
  });
  document.querySelectorAll(".tpl-pane").forEach((p) => {
    p.classList.toggle("active", p.id === `pane-${tpl}`);
  });
  renderCurrentWidget();
}

function setIceDisplayMode(mode) {
  state.iceDisplayMode = mode;
  document.getElementById("iceModeQrBtn").classList.toggle("active", mode === "qr");
  document.getElementById("iceModeTextBtn").classList.toggle("active", mode === "text");
  document.getElementById("qrModeControls").style.display = mode === "qr" ? "block" : "none";
  document.getElementById("iceTextControls").style.display = mode === "text" ? "block" : "none";
  renderCurrentWidget();
}

function setPhotoSourceMode(mode) {
  state.photoSourceMode = mode;
  document.getElementById("modeCalibBtn").classList.toggle("active", mode === "calib");
  document.getElementById("modeUploadBtn").classList.toggle("active", mode === "upload");
  document.getElementById("uploadControls").style.display = mode === "upload" ? "flex" : "none";
  renderCurrentWidget();
}

/* --- Presets --- */
const STATUS_PRESETS = {
  dnd:     { banner: "DO NOT DISTURB", head: "DEEP FOCUS",  sub: "Heads down work",    foot: "MESSAGE ON SLACK", theme: "red" },
  meeting: { banner: "ON AIR • BUSY",  head: "IN MEETING",  sub: "Video call active",  foot: "KNOCK IF URGENT",  theme: "red" },
  focus:   { banner: "SPRINT MODE",    head: "FLOW STATE",  sub: "Building & shipping",foot: "BACK AT 16:00",    theme: "poster" },
  free:    { banner: "OPEN DESK",      head: "AVAILABLE",   sub: "Come say hello!",    foot: "FREE TO CHAT",     theme: "black" }
};

const QR_PRESETS = {
  ice:   { head: "IF FOUND • SCAN ME", qr: "tel:+4915100000000",                  foot: "CALL OWNER • THANK YOU", theme: "red" },
  vcard: { head: "CONTACT ME",         qr: "mailto:hello@example.com",            foot: "SCAN TO EMAIL",          theme: "black" },
  wifi:  { head: "GUEST WI-FI",        qr: "WIFI:S:HomeNetwork;T:WPA;P:secret;;", foot: "SCAN TO JOIN WI-FI",     theme: "yellow" }
};

const ICE_TEXT_PRESETS = {
  emergency: {
    head: "✚ EMERGENCY • ICE",
    theme: "red",
    name: "JANE DOE",
    phone: "+49 151 00000000",
    line2: "ICE: ALEX +49 170 123456",
    med: "BLOOD: O+ • NO ALLERGIES",
    foot: "PLEASE CALL IMMEDIATELY"
  },
  medical: {
    head: "⚠ MEDICAL ALERT",
    theme: "yellow",
    name: "PENICILLIN ALLERGY",
    phone: "ICE: +49 151 00000000",
    line2: "ASTHMA INHALER IN BAG",
    med: "BLOOD TYPE: A+",
    foot: "SHOW TO PARAMEDICS"
  },
  lost: {
    head: "IF FOUND • CALL ME",
    theme: "black",
    name: "REWARD OFFERED",
    phone: "+49 151 00000000",
    line2: "hello@example.com",
    med: "",
    foot: "THANK YOU FOR HELPING!"
  }
};

/* --- Event Listeners --- */
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => switchTemplate(btn.dataset.tpl));
});

document.querySelectorAll(".prio-toggle").forEach((btn) => {
  btn.addEventListener("click", () => {
    btn.classList.toggle("hot");
    renderCurrentWidget();
  });
});

document.getElementById("fillTodayBtn").addEventListener("click", () => {
  const now = new Date();
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  document.getElementById("tasksTitle").value = days[now.getDay()];
  document.getElementById("tasksDate").value = `${months[now.getMonth()]} ${now.getDate()}`;
  renderCurrentWidget();
});

document.querySelectorAll("[data-status-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const p = STATUS_PRESETS[btn.dataset.statusPreset];
    if (!p) return;
    document.getElementById("stBanner").value = p.banner;
    document.getElementById("stHeadline").value = p.head;
    document.getElementById("stSub").value = p.sub;
    document.getElementById("stFooter").value = p.foot;
    document.getElementById("stTheme").value = p.theme;
    renderCurrentWidget();
  });
});

document.getElementById("iceModeQrBtn").addEventListener("click", () => setIceDisplayMode("qr"));
document.getElementById("iceModeTextBtn").addEventListener("click", () => setIceDisplayMode("text"));

document.querySelectorAll("[data-qr-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const p = QR_PRESETS[btn.dataset.qrPreset];
    if (!p) return;
    document.getElementById("qrHeader").value = p.head;
    document.getElementById("qrPayload").value = p.qr;
    document.getElementById("qrFooter").value = p.foot;
    document.getElementById("qrTheme").value = p.theme;
    renderCurrentWidget();
  });
});

document.querySelectorAll("[data-ice-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const p = ICE_TEXT_PRESETS[btn.dataset.icePreset];
    if (!p) return;
    document.getElementById("iceTextHeader").value = p.head;
    document.getElementById("iceTextTheme").value = p.theme;
    document.getElementById("iceName").value = p.name;
    document.getElementById("icePhone").value = p.phone;
    document.getElementById("iceLine2").value = p.line2;
    document.getElementById("iceAddress").value = p.addr || "";
    document.getElementById("iceMedical").value = p.med;
    document.getElementById("iceTextFooter").value = p.foot;
    renderCurrentWidget();
  });
});

document.getElementById("modeCalibBtn").addEventListener("click", () => setPhotoSourceMode("calib"));
document.getElementById("modeUploadBtn").addEventListener("click", () => {
  setPhotoSourceMode("upload");
  if (!state.uploadedImg) {
    document.getElementById("imgFileInput").click();
  }
});

document.getElementById("imgFileInput").addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      state.uploadedImg = img;
      state.imgOffsetX = 0;
      state.imgOffsetY = 0;
      document.getElementById("imgZoom").value = "1";
      document.getElementById("imgRot").value = "0";
      setPhotoSourceMode("upload");
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

function rotatePhotoBy(deltaDeg) {
  const rotEl = document.getElementById("imgRot");
  let next = (parseFloat(rotEl.value) || 0) + deltaDeg;
  while (next > 180) next -= 360;
  while (next < -180) next += 360;
  rotEl.value = String(Math.round(next));
  renderCurrentWidget();
}

document.getElementById("imgRotLeftBtn").addEventListener("click", () => rotatePhotoBy(-90));
document.getElementById("imgRotRightBtn").addEventListener("click", () => rotatePhotoBy(90));
document.getElementById("imgResetTransformBtn").addEventListener("click", () => {
  state.imgOffsetX = 0;
  state.imgOffsetY = 0;
  state.imgTextX = 100;
  state.imgTextY = 182;
  document.getElementById("imgZoom").value = "1";
  document.getElementById("imgRot").value = "0";
  document.getElementById("imgTextPos").value = "bottom";
  renderCurrentWidget();
});

document.getElementById("imgTextPos").addEventListener("change", (e) => {
  const v = e.target.value;
  if (v === "top") { state.imgTextX = 100; state.imgTextY = 18; }
  else if (v === "center") { state.imgTextX = 100; state.imgTextY = 100; }
  else if (v === "bottom") { state.imgTextX = 100; state.imgTextY = 182; }
  renderCurrentWidget();
});

initCanvasGestures(previewCanvas, state, renderCurrentWidget);

document.querySelectorAll("input, textarea, select").forEach((el) => {
  el.addEventListener("input", renderCurrentWidget);
  el.addEventListener("change", renderCurrentWidget);
});

document.getElementById("connectBtn").addEventListener("click", () => {
  const acceptAll = document.getElementById("acceptAllBle").checked;
  bleManager.connect({ acceptAll });
});

document.getElementById("uploadBtn").addEventListener("click", async () => {
  if (bleManager.isTransferring) return;
  if (!bleManager.isConnected) {
    const acceptAll = document.getElementById("acceptAllBle").checked;
    const ok = await bleManager.connect({ acceptAll });
    if (!ok) return;
  }

  const uploadBtn = document.getElementById("uploadBtn");
  uploadBtn.disabled = true;
  try {
    renderCurrentWidget();
    const packedImage = pack2BitImage(state.currentIndices);
    const slotIndex = parseInt(document.getElementById("slotIndex").value, 10) || 1;
    const chunkSize = parseInt(document.getElementById("chunkSize").value, 10) || 200;
    const writeMode = document.getElementById("writeMode").value;
    await bleManager.uploadImage(packedImage, { slotIndex, chunkSize, writeMode });
  } finally {
    uploadBtn.disabled = false;
  }
});

document.getElementById("clearLogBtn").addEventListener("click", () => {
  document.getElementById("logBox").textContent = "Log cleared.";
});

document.getElementById("downloadPngBtn").addEventListener("click", () => {
  const prevSel = document.getElementById("imgSelectedEl").value;
  document.getElementById("imgSelectedEl").value = "none";
  renderCurrentWidget();
  const dataUrl = previewCanvas.toDataURL("image/png");
  document.getElementById("imgSelectedEl").value = prevSel;
  renderCurrentWidget();

  const a = document.createElement("a");
  a.download = `phototag-${state.activeTemplate}-200x200.png`;
  a.href = dataUrl;
  a.click();
});

/* --- Apple Shortcuts URL Sync --- */
function buildShortcutUrl() {
  const u = new URL(window.location.href.split("?")[0]);
  const p = u.searchParams;
  p.set("tpl", state.activeTemplate);
  p.set("slot", document.getElementById("slotIndex").value);

  if (state.activeTemplate === "tasks") {
    p.set("title", document.getElementById("tasksTitle").value);
    p.set("date", document.getElementById("tasksDate").value);
    p.set("theme", document.getElementById("tasksTheme").value);
    p.set("foot", document.getElementById("tasksFooter").value);
    for (let i = 1; i <= 4; i++) {
      const t = document.getElementById(`t${i}Text`).value;
      if (t) p.set(`t${i}`, t);
      if (document.getElementById(`t${i}Done`).checked) p.set(`d${i}`, "1");
      if (document.getElementById(`t${i}Hot`).classList.contains("hot")) p.set(`hot${i}`, "1");
    }
  } else if (state.activeTemplate === "status") {
    p.set("banner", document.getElementById("stBanner").value);
    p.set("head", document.getElementById("stHeadline").value);
    p.set("sub", document.getElementById("stSub").value);
    p.set("foot", document.getElementById("stFooter").value);
    p.set("theme", document.getElementById("stTheme").value);
  } else if (state.activeTemplate === "qr") {
    p.set("mode", state.iceDisplayMode);
    if (state.iceDisplayMode === "text") {
      p.set("head", document.getElementById("iceTextHeader").value);
      p.set("theme", document.getElementById("iceTextTheme").value);
      p.set("name", document.getElementById("iceName").value);
      p.set("phone", document.getElementById("icePhone").value);
      p.set("line2", document.getElementById("iceLine2").value);
      p.set("addr", document.getElementById("iceAddress").value);
      p.set("med", document.getElementById("iceMedical").value);
      p.set("foot", document.getElementById("iceTextFooter").value);
    } else {
      p.set("head", document.getElementById("qrHeader").value);
      p.set("qr", document.getElementById("qrPayload").value);
      p.set("foot", document.getElementById("qrFooter").value);
      p.set("theme", document.getElementById("qrTheme").value);
    }
  }
  return u.toString();
}

document.getElementById("copyUrlBtn").addEventListener("click", async () => {
  const url = buildShortcutUrl();
  try {
    await navigator.clipboard.writeText(url);
    showToast("Shortcut URL copied to clipboard!");
  } catch (_) {
    prompt("Copy this Shortcut URL:", url);
  }
});

function loadFromUrlParams() {
  const p = new URLSearchParams(window.location.search);
  if (!p.toString()) return;

  if (p.has("slot")) document.getElementById("slotIndex").value = p.get("slot");
  const tpl = p.get("tpl") || (p.has("task1") || p.has("t1") ? "tasks" : "tasks");

  if (tpl === "tasks") {
    if (p.has("title")) document.getElementById("tasksTitle").value = p.get("title");
    if (p.has("date")) document.getElementById("tasksDate").value = p.get("date");
    if (p.has("theme")) document.getElementById("tasksTheme").value = p.get("theme");
    if (p.has("foot")) document.getElementById("tasksFooter").value = p.get("foot");
    if (p.has("t1") || p.has("task1")) {
      for (let i = 1; i <= 4; i++) {
        document.getElementById(`t${i}Text`).value = p.get(`t${i}`) || p.get(`task${i}`) || "";
        document.getElementById(`t${i}Done`).checked = p.get(`d${i}`) === "1";
        document.getElementById(`t${i}Hot`).classList.toggle("hot", p.get(`hot${i}`) === "1");
      }
    }
  } else if (tpl === "status") {
    if (p.has("banner")) document.getElementById("stBanner").value = p.get("banner");
    if (p.has("head")) document.getElementById("stHeadline").value = p.get("head");
    if (p.has("sub")) document.getElementById("stSub").value = p.get("sub");
    if (p.has("foot")) document.getElementById("stFooter").value = p.get("foot");
    if (p.has("theme")) document.getElementById("stTheme").value = p.get("theme");
  } else if (tpl === "qr" || tpl === "ice") {
    const isTextMode = p.get("mode") === "text" || tpl === "ice" || p.has("phone");
    if (isTextMode) {
      if (p.has("head")) document.getElementById("iceTextHeader").value = p.get("head");
      if (p.has("theme")) document.getElementById("iceTextTheme").value = p.get("theme");
      if (p.has("name")) document.getElementById("iceName").value = p.get("name");
      if (p.has("phone")) document.getElementById("icePhone").value = p.get("phone");
      if (p.has("line2")) document.getElementById("iceLine2").value = p.get("line2");
      if (p.has("addr")) document.getElementById("iceAddress").value = p.get("addr");
      if (p.has("med")) document.getElementById("iceMedical").value = p.get("med");
      if (p.has("foot")) document.getElementById("iceTextFooter").value = p.get("foot");
      setIceDisplayMode("text");
    } else {
      if (p.has("head")) document.getElementById("qrHeader").value = p.get("head");
      if (p.has("qr")) document.getElementById("qrPayload").value = p.get("qr");
      if (p.has("foot")) document.getElementById("qrFooter").value = p.get("foot");
      if (p.has("theme")) document.getElementById("qrTheme").value = p.get("theme");
      setIceDisplayMode("qr");
    }
    switchTemplate("qr");
    return;
  } else if (tpl === "test" || tpl === "photo") {
    switchTemplate("photo");
    return;
  }
  switchTemplate(["tasks", "status", "qr", "photo"].includes(tpl) ? tpl : "tasks");
}

// Initialize
loadFromUrlParams();
renderCurrentWidget();
