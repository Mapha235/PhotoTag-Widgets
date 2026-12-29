/**
 * PhotoTag Widget Studio — Main Entry Point, UI Wiring, Presets & URL Sync
 */
import { quantizeCanvas, pack2BitImage } from "./eink-engine.js";
import { PhotoTagBleManager } from "./ble-manager.js";
import { renderActiveWidget } from "./widgets/index.js";
import { drawSelectionOverlay } from "./widgets/photo.js";
import { initCanvasGestures } from "./canvas-gestures.js";
import { encodeQRMatrix } from "./qr-encoder.js";
import {
  THEMES,
  loadTheme,
  saveTheme,
  loadAppState,
  saveAppState,
  clearAppState,
  captureSlotSnapshot,
  captureBleSettings,
  applyBleSettings,
  applySlotSnapshot,
  putPhotoRecord,
  getPhotoRecord,
  deletePhotoRecord,
  listPhotoProfiles,
  hasAnyPhotoRecord,
  clearAllPhotoRecords,
  loadImageFromDataUrl
} from "./storage.js";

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
  uploadedImgDataUrl: null,
  uploadedImgName: "",
  photoProfileId: null,
  imgOffsetX: 0,
  imgOffsetY: 0,
  imgTextX: 100,
  imgTextY: 182,
  lastTextBox: null,
  lastPhotoBox: null,
  currentIndices: new Uint8Array(200 * 200)
};

// Persistence state: slot snapshots are ONLY saved when uploaded to the PhotoTag
const defaultSlotSnapshot = captureSlotSnapshot(state);
let activeSlot = document.getElementById("slotIndex").value || "1";
const appStore = {
  activeSlot,
  ble: captureBleSettings(),
  slots: {
    "1": null,
    "2": null
  }
};

function saveMetaState() {
  appStore.activeSlot = activeSlot;
  appStore.ble = captureBleSettings();
  saveAppState(appStore);
}

function updatePresetButtons() {
  const hasSlot1 = !!appStore.slots["1"];
  const hasSlot2 = !!appStore.slots["2"];
  const hasAny = hasSlot1 || hasSlot2;
  const slotSelect = document.getElementById("slotIndex");
  const restoreBtn = document.getElementById("restoreSlotBtn");
  const clearBtn = document.getElementById("resetSavedDataBtn");
  if (slotSelect) slotSelect.disabled = !hasAny;
  if (restoreBtn) restoreBtn.disabled = !appStore.slots[activeSlot];
  if (clearBtn) clearBtn.disabled = !hasAny;
}

async function saveUploadedSlotProfile(slotKey) {
  appStore.activeSlot = slotKey;
  appStore.ble = captureBleSettings();
  appStore.slots[slotKey] = captureSlotSnapshot(state);
  saveAppState(appStore);

  if (state.photoSourceMode === "upload" && state.uploadedImgDataUrl) {
    await putPhotoRecord({
      id: `slot_${slotKey}_current`,
      name: state.uploadedImgName,
      dataUrl: state.uploadedImgDataUrl,
      isSlotAuto: true,
      updatedAt: Date.now()
    });
  }
  updatePresetButtons();
}

function syncTabAndModeButtons() {
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tpl === state.activeTemplate);
  });
  document.querySelectorAll(".tpl-pane").forEach((p) => {
    p.classList.toggle("active", p.id === `pane-${state.activeTemplate}`);
  });
  document.getElementById("iceModeQrBtn").classList.toggle("active", state.iceDisplayMode === "qr");
  document.getElementById("iceModeTextBtn").classList.toggle("active", state.iceDisplayMode === "text");
  document.getElementById("qrModeControls").style.display = state.iceDisplayMode === "qr" ? "block" : "none";
  document.getElementById("iceTextControls").style.display = state.iceDisplayMode === "text" ? "block" : "none";
  document.getElementById("modeCalibBtn").classList.toggle("active", state.photoSourceMode === "calib");
  document.getElementById("modeUploadBtn").classList.toggle("active", state.photoSourceMode === "upload");
  document.getElementById("uploadControls").style.display = state.photoSourceMode === "upload" ? "flex" : "none";
}

async function refreshPhotoProfileDropdown(selectedId = "") {
  const select = document.getElementById("photoProfileSelect");
  if (!select) return;
  const profiles = await listPhotoProfiles();
  select.innerHTML = "";
  const emptyOpt = document.createElement("option");
  emptyOpt.value = "";
  emptyOpt.textContent = profiles.length ? "— Select saved profile —" : "— No saved profiles —";
  select.appendChild(emptyOpt);
  for (const prof of profiles) {
    const opt = document.createElement("option");
    opt.value = prof.id;
    opt.textContent = prof.name || "Untitled Photo";
    select.appendChild(opt);
  }
  select.value = selectedId && profiles.some((p) => p.id === selectedId) ? selectedId : "";
}

function capturePhotoSettings() {
  return {
    imgFit: document.getElementById("imgFit").value,
    imgDither: document.getElementById("imgDither").value,
    imgZoom: document.getElementById("imgZoom").value,
    imgRot: document.getElementById("imgRot").value,
    imgCaption: document.getElementById("imgCaption").value,
    imgTextPos: document.getElementById("imgTextPos").value,
    imgTextStyle: document.getElementById("imgTextStyle").value,
    imgBgStyle: document.getElementById("imgBgStyle").value,
    imgTextSize: document.getElementById("imgTextSize").value,
    imgTextRot: document.getElementById("imgTextRot").value,
    imgOffsetX: state.imgOffsetX,
    imgOffsetY: state.imgOffsetY,
    imgTextX: state.imgTextX,
    imgTextY: state.imgTextY
  };
}

function applyPhotoSettings(s) {
  if (!s || typeof s !== "object") return;
  for (const k of ["imgFit", "imgDither", "imgZoom", "imgRot", "imgCaption", "imgTextPos", "imgTextStyle", "imgBgStyle", "imgTextSize", "imgTextRot"]) {
    const el = document.getElementById(k);
    if (el && s[k] !== undefined) el.value = s[k];
  }
  state.imgOffsetX = typeof s.imgOffsetX === "number" ? s.imgOffsetX : 0;
  state.imgOffsetY = typeof s.imgOffsetY === "number" ? s.imgOffsetY : 0;
  state.imgTextX = typeof s.imgTextX === "number" ? s.imgTextX : 100;
  state.imgTextY = typeof s.imgTextY === "number" ? s.imgTextY : 182;
}

async function getNextPhotoProfileId() {
  const profiles = await listPhotoProfiles();
  let maxId = 0;
  for (const prof of profiles) {
    const num = Number(prof.id);
    if (Number.isInteger(num) && num > maxId) maxId = num;
  }
  return String(maxId + 1);
}

async function saveCurrentPhotoProfile(nameOverride, idOverride) {
  if (!state.uploadedImgDataUrl) return null;
  const id = idOverride || (await getNextPhotoProfileId());
  const name = (nameOverride || state.uploadedImgName || `Photo ${new Date().toLocaleDateString()}`).trim();
  const ok = await putPhotoRecord({
    id,
    name,
    dataUrl: state.uploadedImgDataUrl,
    settings: capturePhotoSettings(),
    isSlotAuto: false,
    updatedAt: Date.now()
  });
  if (!ok) return null;
  state.photoProfileId = id;
  state.uploadedImgName = name;
  await refreshPhotoProfileDropdown(id);
  return { id, name };
}

async function loadSlotPhotoFromDb(slotKey, preferredProfileId, fromUrlProfile = false) {
  let rec = null;
  if (preferredProfileId) {
    rec = await getPhotoRecord(preferredProfileId);
  }
  if (!rec && fromUrlProfile) {
    if (activeSlot === slotKey) {
      state.photoProfileId = null;
      state.uploadedImg = null;
      state.uploadedImgDataUrl = null;
      state.uploadedImgName = "";
      renderCurrentWidget();
    }
    showToast(`Photo profile "${preferredProfileId}" does not exist on this device.`);
    return false;
  }
  if (!rec) {
    rec = await getPhotoRecord(`slot_${slotKey}_current`);
  }
  if (rec && rec.dataUrl) {
    try {
      const img = await loadImageFromDataUrl(rec.dataUrl);
      if (activeSlot !== slotKey) return false; // slot changed while loading
      state.uploadedImg = img;
      state.uploadedImgDataUrl = rec.dataUrl;
      state.uploadedImgName = rec.name || "";
      if (fromUrlProfile && rec.settings) {
        applyPhotoSettings(rec.settings);
      }
      renderCurrentWidget();
      return true;
    } catch (_) {
      state.uploadedImg = null;
      state.uploadedImgDataUrl = null;
      return false;
    }
  } else if (activeSlot === slotKey) {
    state.uploadedImg = null;
    state.uploadedImgDataUrl = null;
    state.uploadedImgName = "";
    renderCurrentWidget();
  }
  return false;
}

async function restoreActiveSlotProfile(showFeedback = false) {
  applySlotSnapshot(appStore.slots[activeSlot], state, defaultSlotSnapshot);
  syncTabAndModeButtons();
  state.uploadedImg = null;
  state.uploadedImgDataUrl = null;
  state.uploadedImgName = "";

  const profSelect = document.getElementById("photoProfileSelect");
  if (profSelect) profSelect.value = state.photoProfileId || "";

  renderCurrentWidget();
  await loadSlotPhotoFromDb(activeSlot, state.photoProfileId);
  if (showFeedback) {
    showToast(appStore.slots[activeSlot]
      ? `Restored Slot ${activeSlot} saved profile`
      : `Slot ${activeSlot} has no saved upload yet — reset to defaults`);
  }
}

function switchActiveSlot(newSlot) {
  if (newSlot === activeSlot) return;
  activeSlot = newSlot;
  saveMetaState();
  updatePresetButtons();
  renderCurrentWidget();
  showToast(`Preview profile set to Slot ${activeSlot}`);
}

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
    const guidePill = document.getElementById("guideBleStatusPill");
    const guideTxt = document.getElementById("guideBleStatusText");
    const wakeHint = document.getElementById("connectWakeHint");
    const btn = document.getElementById("connectBtn");
    if (connected) {
      const label = devName || "PhotoTag Connected";
      pill.classList.add("connected");
      txt.textContent = label;
      if (guidePill) guidePill.classList.add("connected");
      if (guideTxt) guideTxt.textContent = label;
      if (wakeHint) wakeHint.style.display = "none";
      btn.innerHTML = "<span>Connected ✓ (Tap to Reconnect)</span>";
    } else {
      pill.classList.remove("connected");
      txt.textContent = "Disconnected";
      if (guidePill) guidePill.classList.remove("connected");
      if (guideTxt) guideTxt.textContent = "Disconnected";
      if (wakeHint) wakeHint.style.display = "";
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

function drawPageIndicator(ctx, slotNum, pos = "bottom-right") {
  const label = Number(slotNum) === 2 ? "II" : "I";
  ctx.save();
  ctx.font = `900 11px Georgia, "Times New Roman", serif`;
  const w = Math.max(16, Math.ceil(ctx.measureText(label).width) + 8);
  const h = 15;
  const x = pos.endsWith("left") ? 3 : 200 - w - 3;
  const y = pos.startsWith("top") ? 3 : 200 - h - 3;

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
  ctx.restore();
}

function renderCurrentWidget() {
  updatePreviewDragState();
  rawCtx.save();
  const useDither = renderActiveWidget(rawCtx, state);
  rawCtx.restore();

  const uploadSlotNum = parseInt(document.getElementById("uploadSlotIndex")?.value, 10) || 1;
  const uploadBtnSpan = document.querySelector("#uploadBtn span");
  if (uploadBtnSpan) {
    uploadBtnSpan.textContent = `Upload Widget to E-Ink (Slot ${uploadSlotNum})`;
  }

  const showPage = !!document.getElementById("showPageIndicator")?.checked;
  const posWrap = document.getElementById("pageIndicatorPosWrap");
  if (posWrap) posWrap.style.display = showPage ? "flex" : "none";
  if (showPage) {
    const pos = document.getElementById("pageIndicatorPos")?.value || "bottom-right";
    drawPageIndicator(rawCtx, uploadSlotNum, pos);
  }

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
    const dataUrl = reader.result;
    const img = new Image();
    img.onload = () => {
      state.uploadedImg = img;
      state.uploadedImgDataUrl = dataUrl;
      state.uploadedImgName = file.name.replace(/\.[^.]+$/, "");
      state.photoProfileId = null;
      state.imgOffsetX = 0;
      state.imgOffsetY = 0;
      document.getElementById("imgZoom").value = "1";
      document.getElementById("imgRot").value = "0";
      document.getElementById("photoProfileSelect").value = "";
      setPhotoSourceMode("upload");
    };
    img.src = dataUrl;
  };
  reader.readAsDataURL(file);
});

document.getElementById("savePhotoProfileBtn").addEventListener("click", async () => {
  if (!state.uploadedImgDataUrl) {
    showToast("Upload a custom image first");
    return;
  }
  const suggested = state.uploadedImgName || `Photo ${new Date().toLocaleDateString()}`;
  const name = prompt("Save photo profile as:", suggested);
  if (!name || !name.trim()) return;

  const saved = await saveCurrentPhotoProfile(name.trim());
  if (saved) {
    showToast(`Saved profile "${saved.name}"`);
  } else {
    showToast("Could not save profile (storage unavailable)");
  }
});

document.getElementById("photoProfileSelect").addEventListener("change", async (e) => {
  const id = e.target.value;
  if (!id) {
    state.photoProfileId = null;
    return;
  }
  const rec = await getPhotoRecord(id);
  if (!rec || !rec.dataUrl) {
    showToast("Saved profile not found");
    return;
  }
  try {
    const img = await loadImageFromDataUrl(rec.dataUrl);
    state.uploadedImg = img;
    state.uploadedImgDataUrl = rec.dataUrl;
    state.uploadedImgName = rec.name || "";
    state.photoProfileId = id;

    if (rec.settings) {
      applyPhotoSettings(rec.settings);
    }

    setPhotoSourceMode("upload");
    showToast(`Loaded "${rec.name}"`);
  } catch (_) {
    showToast("Failed to load saved image");
  }
});

document.getElementById("deletePhotoProfileBtn").addEventListener("click", async () => {
  const sel = document.getElementById("photoProfileSelect");
  const id = sel.value;
  if (!id) return;
  const label = sel.options[sel.selectedIndex]?.textContent || "this profile";
  if (!confirm(`Delete saved photo profile "${label}"?`)) return;

  await deletePhotoRecord(id);
  if (state.photoProfileId === id) {
    state.photoProfileId = null;
  }
  await refreshPhotoProfileDropdown("");
  showToast("Deleted saved profile");
});

document.getElementById("slotIndex").addEventListener("change", (e) => {
  switchActiveSlot(e.target.value);
});

document.getElementById("restoreSlotBtn").addEventListener("click", () => {
  restoreActiveSlotProfile(true);
});

document.getElementById("resetSavedDataBtn").addEventListener("click", async () => {
  if (!confirm("Reset all saved slot data and photo profiles back to defaults?")) return;
  clearAppState();
  await clearAllPhotoRecords();
  appStore.slots["1"] = null;
  appStore.slots["2"] = null;
  state.uploadedImg = null;
  state.uploadedImgDataUrl = null;
  state.uploadedImgName = "";
  state.photoProfileId = null;
  applySlotSnapshot(defaultSlotSnapshot, state, defaultSlotSnapshot);
  syncTabAndModeButtons();
  await refreshPhotoProfileDropdown("");
  updatePresetButtons();
  renderCurrentWidget();
  showToast("Reset to defaults");
});

function rotateRangeBy(id, deltaDeg) {
  const rotEl = document.getElementById(id);
  if (!rotEl) return;
  let next = (parseFloat(rotEl.value) || 0) + deltaDeg;
  while (next > 180) next -= 360;
  while (next < -180) next += 360;
  rotEl.value = String(Math.round(next));
  renderCurrentWidget();
}

document.getElementById("imgRotLeftBtn").addEventListener("click", () => rotateRangeBy("imgRot", -90));
document.getElementById("imgRotRightBtn").addEventListener("click", () => rotateRangeBy("imgRot", 90));
document.getElementById("imgResetTransformBtn").addEventListener("click", () => {
  state.imgOffsetX = 0;
  state.imgOffsetY = 0;
  document.getElementById("imgZoom").value = "1";
  document.getElementById("imgRot").value = "0";
  renderCurrentWidget();
});

document.getElementById("imgTextRotLeftBtn").addEventListener("click", () => rotateRangeBy("imgTextRot", -90));
document.getElementById("imgTextRotRightBtn").addEventListener("click", () => rotateRangeBy("imgTextRot", 90));
document.getElementById("imgTextResetRotBtn").addEventListener("click", () => {
  document.getElementById("imgTextRot").value = "0";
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
  if (el.id === "slotIndex" || el.id === "photoProfileSelect" || el.id === "imgFileInput") return;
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
    const slotIndex = parseInt(document.getElementById("uploadSlotIndex").value, 10) || 1;
    const chunkSize = parseInt(document.getElementById("chunkSize").value, 10) || 200;
    const writeMode = document.getElementById("writeMode").value;
    const ok = await bleManager.uploadImage(packedImage, { slotIndex, chunkSize, writeMode });
    if (ok) {
      await saveUploadedSlotProfile(String(slotIndex));
      showToast(`Saved Slot ${slotIndex} profile!`);
    }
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
  p.set("slot", document.getElementById("uploadSlotIndex").value);
  const showPage = !!document.getElementById("showPageIndicator")?.checked;
  p.set("pageNum", showPage ? "1" : "0");
  if (showPage) {
    p.set("pagePos", document.getElementById("pageIndicatorPos")?.value || "bottom-right");
  }
  if (document.getElementById("exportSaveParam")?.checked) {
    p.set("save", "1");
  }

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
  } else if (state.activeTemplate === "photo") {
    if (state.photoSourceMode === "upload" && state.photoProfileId) {
      p.set("profile", state.photoProfileId);
    }
  }
  return u.toString();
}

document.getElementById("copyUrlBtn").addEventListener("click", async () => {
  if (state.activeTemplate === "photo" && state.photoSourceMode === "upload" && state.uploadedImgDataUrl) {
    const saved = await saveCurrentPhotoProfile(state.uploadedImgName, state.photoProfileId);
    if (!saved) {
      showToast("Could not save photo profile (storage unavailable)");
    }
  }
  const url = buildShortcutUrl();
  const copyHint = document.getElementById("copyUrlHint");
  try {
    await navigator.clipboard.writeText(url);
    showToast("Shortcut URL copied to clipboard!");
    if (copyHint) copyHint.style.display = "block";
  } catch (_) {
    prompt("Copy this Shortcut URL:", url);
    if (copyHint) copyHint.style.display = "block";
  }
});

function setSelectIfValid(id, rawValue) {
  const el = document.getElementById(id);
  if (!el || rawValue === null || rawValue === undefined) return false;
  const val = String(rawValue).trim().toLowerCase();
  const valid = Array.from(el.options).some((opt) => opt.value.toLowerCase() === val);
  if (!valid) return false;
  const match = Array.from(el.options).find((opt) => opt.value.toLowerCase() === val);
  el.value = match.value;
  return true;
}

function loadFromUrlParams() {
  const p = new URLSearchParams(window.location.search);
  if (!p.toString()) return false;

  if (p.has("slot")) {
    setSelectIfValid("slotIndex", p.get("slot"));
    setSelectIfValid("uploadSlotIndex", p.get("slot"));
  }
  if (p.has("pageNum")) {
    const cb = document.getElementById("showPageIndicator");
    if (cb) cb.checked = p.get("pageNum") === "1";
  }
  if (p.has("pagePos")) {
    setSelectIfValid("pageIndicatorPos", p.get("pagePos"));
  }
  const tplRaw = (p.get("tpl") || "").trim().toLowerCase();
  const tpl = tplRaw || "tasks";

  const hasWidgetParam = [
    "tpl", "title", "date", "theme", "foot",
    "t1", "t2", "t3", "t4", "task1", "task2", "task3", "task4",
    "d1", "d2", "d3", "d4", "hot1", "hot2", "hot3", "hot4",
    "banner", "head", "sub", "mode", "qr",
    "name", "phone", "line2", "addr", "med",
    "profile", "pageNum", "pagePos"
  ].some((k) => p.has(k));

  if (tpl === "tasks") {
    if (p.has("title")) document.getElementById("tasksTitle").value = p.get("title");
    if (p.has("date")) document.getElementById("tasksDate").value = p.get("date");
    if (p.has("theme")) setSelectIfValid("tasksTheme", p.get("theme"));
    if (p.has("foot")) document.getElementById("tasksFooter").value = p.get("foot");
    const hasAnyTask = [1, 2, 3, 4].some(
      (i) => p.has(`t${i}`) || p.has(`task${i}`) || p.has(`d${i}`) || p.has(`hot${i}`)
    );
    if (hasAnyTask) {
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
    if (p.has("theme")) setSelectIfValid("stTheme", p.get("theme"));
  } else if (tpl === "qr" || tpl === "ice") {
    const modeParam = (p.get("mode") || "").trim().toLowerCase();
    const isTextMode = modeParam === "text" || (modeParam !== "qr" && (tpl === "ice" || p.has("phone")));
    if (isTextMode) {
      if (p.has("head")) document.getElementById("iceTextHeader").value = p.get("head");
      if (p.has("theme")) setSelectIfValid("iceTextTheme", p.get("theme"));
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
      if (p.has("theme")) setSelectIfValid("qrTheme", p.get("theme"));
      setIceDisplayMode("qr");
    }
    switchTemplate("qr");
    return hasWidgetParam;
  } else if (tpl === "test" || tpl === "photo") {
    const profileId = (p.get("profile") || "").trim();
    if (profileId) {
      state.photoProfileId = profileId;
      setPhotoSourceMode("upload");
    } else if (tpl === "test") {
      setPhotoSourceMode("calib");
    }
    switchTemplate("photo");
    return hasWidgetParam;
  }
  switchTemplate(["tasks", "status", "qr", "photo"].includes(tpl) ? tpl : "tasks");
  return hasWidgetParam;
}

const BLUEFY_APPSTORE_URL = "https://apps.apple.com/app/bluefy-web-ble-browser/id1492822055";

function renderBluefyQr() {
  const canvas = document.getElementById("bluefyQrCanvas");
  if (!canvas) return;
  const qr = encodeQRMatrix(BLUEFY_APPSTORE_URL);
  if (!qr) return;
  const ctx = canvas.getContext("2d");
  const size = canvas.width;
  const quiet = 2;
  const totalModules = qr.size + quiet * 2;
  const scale = Math.max(2, Math.floor(size / totalModules));
  const drawSize = qr.size * scale;
  const offset = Math.floor((size - drawSize) / 2);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#000000";
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        ctx.fillRect(offset + c * scale, offset + r * scale, scale, scale);
      }
    }
  }
}

const THEME_META = {
  dark:   { label: "Dark",        themeColor: "#111318" },
  light:  { label: "Light",       themeColor: "#ffffff" },
  pastel: { label: "Cozy Pastel", themeColor: "#ede4df" }
};

function applyTheme(theme, { persist = false, announce = false } = {}) {
  const safeTheme = THEMES.includes(theme) ? theme : "pastel";
  document.documentElement.dataset.theme = safeTheme;

  const meta = THEME_META[safeTheme];
  const metaTag = document.querySelector('meta[name="theme-color"]');
  if (metaTag && meta) metaTag.setAttribute("content", meta.themeColor);

  const btn = document.getElementById("themeSliderBtn");
  if (btn) {
    const idx = THEMES.indexOf(safeTheme);
    const nextTheme = THEMES[(idx + 1) % THEMES.length];
    const nextLabel = THEME_META[nextTheme].label;
    btn.setAttribute("aria-label", `Theme: ${meta.label}. Tap to switch to ${nextLabel} theme.`);
    btn.setAttribute("title", `Theme: ${meta.label} — tap for ${nextLabel}`);
  }

  if (persist) saveTheme(safeTheme);
  if (announce) showToast(`Theme: ${meta.label}`);
}

const themeSliderBtn = document.getElementById("themeSliderBtn");
if (themeSliderBtn) {
  themeSliderBtn.addEventListener("click", () => {
    const current = THEMES.includes(document.documentElement.dataset.theme)
      ? document.documentElement.dataset.theme
      : "pastel";
    const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
    applyTheme(next, { persist: true, announce: true });
  });
}

// Initialize: restore theme -> localStorage (per-slot) -> apply URL overrides -> load IndexedDB photo
async function initApp() {
  applyTheme(loadTheme());
  renderBluefyQr();
  const saved = loadAppState();
  const hasLocalStorage = !!(saved && (saved.slots?.["1"] || saved.slots?.["2"] || saved.activeSlot));
  const hasPhotos = await hasAnyPhotoRecord();

  // Expand connection guide automatically on first-time setup (both storages empty)
  const guideDetails = document.getElementById("connectGuideDetails");
  if (guideDetails && !hasLocalStorage && !hasPhotos) {
    guideDetails.open = true;
  }

  if (saved) {
    if (saved.ble) applyBleSettings(saved.ble);
    if (saved.slots && typeof saved.slots === "object") {
      appStore.slots["1"] = saved.slots["1"] || null;
      appStore.slots["2"] = saved.slots["2"] || null;
    }
    if (saved.activeSlot === "1" || saved.activeSlot === "2") {
      activeSlot = saved.activeSlot;
      document.getElementById("slotIndex").value = activeSlot;
    }
    applySlotSnapshot(appStore.slots[activeSlot], state, defaultSlotSnapshot);
    syncTabAndModeButtons();
  }

  // URL query parameters (e.g. Apple Shortcuts) override saved state
  const params = new URLSearchParams(window.location.search);
  if (params.has("slot") && (params.get("slot") === "1" || params.get("slot") === "2")) {
    activeSlot = params.get("slot");
    document.getElementById("slotIndex").value = activeSlot;
    document.getElementById("uploadSlotIndex").value = activeSlot;
    applySlotSnapshot(appStore.slots[activeSlot], state, defaultSlotSnapshot);
    syncTabAndModeButtons();
  }
  const appliedFromUrl = loadFromUrlParams();
  const hasProfileParam = !!(params.get("profile") || "").trim();
  const saveParam = (params.get("save") || "").trim().toLowerCase();
  const shouldSaveFromUrl = saveParam === "1" || saveParam === "true";

  await refreshPhotoProfileDropdown(state.photoProfileId || "");
  const profileFound = await loadSlotPhotoFromDb(activeSlot, state.photoProfileId, hasProfileParam);

  if (appliedFromUrl && shouldSaveFromUrl && (!hasProfileParam || profileFound)) {
    await saveUploadedSlotProfile(activeSlot);
  }

  updatePresetButtons();
  renderCurrentWidget();
}

initApp();
