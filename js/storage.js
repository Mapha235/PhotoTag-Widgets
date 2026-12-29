/**
 * PhotoTag Widget Studio — Client-Side Persistence (localStorage + IndexedDB)
 *
 * - localStorage: per-slot widget inputs, active tab/sub-mode, drag offsets & BLE settings.
 * - IndexedDB:    binary photo blobs for current slot auto-restore + named photo profiles.
 */

const LS_KEY = "phototag.state.v1";
const THEME_KEY = "phototag.theme.v1";
const DB_NAME = "phototag_studio_db";
const DB_VERSION = 1;
const STORE_PHOTOS = "photo_profiles";

export const THEMES = ["dark", "light", "pastel"];

export function loadTheme() {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return THEMES.includes(t) ? t : "pastel";
  } catch (_) {
    return "pastel";
  }
}

export function saveTheme(theme) {
  try {
    if (!THEMES.includes(theme)) return false;
    localStorage.setItem(THEME_KEY, theme);
    return true;
  } catch (_) {
    return false;
  }
}

export const TEXT_FIELD_IDS = [
  // Tasks
  "tasksTitle", "tasksDate", "tasksTheme", "tasksFooter",
  "t1Text", "t2Text", "t3Text", "t4Text",
  // Status
  "stBanner", "stHeadline", "stSub", "stFooter", "stTheme",
  // QR
  "qrHeader", "qrTheme", "qrPayload", "qrFooter",
  // ICE Text
  "iceTextHeader", "iceTextTheme", "iceName", "icePhone",
  "iceLine2", "iceAddress", "iceMedical", "iceTextFooter",
  // Photo
  "imgFit", "imgDither", "imgZoom", "imgRot", "imgCaption",
  "imgSelectedEl", "imgTextPos", "imgTextStyle", "imgBgStyle", "imgTextSize", "imgTextRot",
  // Page indicator
  "pageIndicatorPos"
];

export const CHECK_FIELD_IDS = [
  "t1Done", "t2Done", "t3Done", "t4Done",
  "showPageIndicator"
];

export const PRIO_BTN_IDS = [
  "t1Hot", "t2Hot", "t3Hot", "t4Hot"
];

export const BLE_FIELD_IDS = [
  "chunkSize", "writeMode"
];

export function loadAppState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_) {
    return null;
  }
}

export function saveAppState(appState) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(appState));
    return true;
  } catch (_) {
    return false;
  }
}

export function clearAppState() {
  try {
    localStorage.removeItem(LS_KEY);
  } catch (_) {}
}

export function captureSlotSnapshot(state) {
  const fields = {};
  for (const id of TEXT_FIELD_IDS) {
    const el = document.getElementById(id);
    if (el) fields[id] = el.value;
  }
  for (const id of CHECK_FIELD_IDS) {
    const el = document.getElementById(id);
    if (el) fields[id] = !!el.checked;
  }
  for (const id of PRIO_BTN_IDS) {
    const el = document.getElementById(id);
    if (el) fields[id] = el.classList.contains("hot");
  }
  return {
    activeTemplate: state.activeTemplate,
    iceDisplayMode: state.iceDisplayMode,
    photoSourceMode: state.photoSourceMode,
    imgOffsetX: state.imgOffsetX,
    imgOffsetY: state.imgOffsetY,
    imgTextX: state.imgTextX,
    imgTextY: state.imgTextY,
    photoProfileId: state.photoProfileId || null,
    fields
  };
}

export function captureBleSettings() {
  const ble = {};
  for (const id of BLE_FIELD_IDS) {
    const el = document.getElementById(id);
    if (el) ble[id] = el.value;
  }
  const acceptAll = document.getElementById("acceptAllBle");
  if (acceptAll) ble.acceptAllBle = !!acceptAll.checked;
  return ble;
}

export function applyBleSettings(ble) {
  if (!ble || typeof ble !== "object") return;
  for (const id of BLE_FIELD_IDS) {
    const el = document.getElementById(id);
    if (el && ble[id] !== undefined) el.value = ble[id];
  }
  const acceptAll = document.getElementById("acceptAllBle");
  if (acceptAll && typeof ble.acceptAllBle === "boolean") {
    acceptAll.checked = ble.acceptAllBle;
  }
}

export function applySlotSnapshot(snapshot, state, fallbackSnapshot) {
  const snap = snapshot || fallbackSnapshot;
  if (!snap) return;

  const fields = snap.fields || {};
  for (const id of TEXT_FIELD_IDS) {
    const el = document.getElementById(id);
    if (el && fields[id] !== undefined) el.value = fields[id];
  }
  for (const id of CHECK_FIELD_IDS) {
    const el = document.getElementById(id);
    if (el && typeof fields[id] === "boolean") el.checked = fields[id];
  }
  for (const id of PRIO_BTN_IDS) {
    const el = document.getElementById(id);
    if (el && typeof fields[id] === "boolean") el.classList.toggle("hot", fields[id]);
  }

  state.activeTemplate = snap.activeTemplate || "tasks";
  state.iceDisplayMode = snap.iceDisplayMode || "qr";
  state.photoSourceMode = snap.photoSourceMode || "calib";
  state.imgOffsetX = typeof snap.imgOffsetX === "number" ? snap.imgOffsetX : 0;
  state.imgOffsetY = typeof snap.imgOffsetY === "number" ? snap.imgOffsetY : 0;
  state.imgTextX = typeof snap.imgTextX === "number" ? snap.imgTextX : 100;
  state.imgTextY = typeof snap.imgTextY === "number" ? snap.imgTextY : 182;
  state.photoProfileId = snap.photoProfileId || null;
}

/* =========================================================================
 * IndexedDB Photo Profile Store
 * ========================================================================= */
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
          db.createObjectStore(STORE_PHOTOS, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function putPhotoRecord(record) {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, "readwrite");
      tx.objectStore(STORE_PHOTOS).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

export async function getPhotoRecord(id) {
  if (!id) return null;
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, "readonly");
      const req = tx.objectStore(STORE_PHOTOS).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

export async function deletePhotoRecord(id) {
  if (!id) return false;
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, "readwrite");
      tx.objectStore(STORE_PHOTOS).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

export async function listPhotoProfiles() {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, "readonly");
      const req = tx.objectStore(STORE_PHOTOS).getAll();
      req.onsuccess = () => {
        const all = req.result || [];
        // Exclude internal per-slot autosave entries from the user profile dropdown
        resolve(all.filter((r) => !r.isSlotAuto).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
      };
      req.onerror = () => resolve([]);
    } catch (_) {
      resolve([]);
    }
  });
}

export async function hasAnyPhotoRecord() {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, "readonly");
      const req = tx.objectStore(STORE_PHOTOS).count();
      req.onsuccess = () => resolve((req.result || 0) > 0);
      req.onerror = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

export async function clearAllPhotoRecords() {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PHOTOS, "readwrite");
      tx.objectStore(STORE_PHOTOS).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (_) {
      resolve(false);
    }
  });
}

export function loadImageFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = dataUrl;
  });
}
