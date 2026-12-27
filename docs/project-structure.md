## Project Structure

```text
phototag-studio/
├── index.html                 # Markup and <script type="module"> entry
├── README.md                  # Project documentation
├── docs/
│   ├── project-structure.md   # Architecture and module guide
│   └── shortcuts-url-parameters.md # Apple Shortcuts query param reference
├── css/
│   └── styles.css             # Theme variables, layout, hardware mockup, controls
└── js/
    ├── app.js                 # State, UI wiring, presets, page indicator, PNG export, URL sync
    ├── storage.js             # localStorage per-slot snapshots & IndexedDB photo profiles
    ├── canvas-gestures.js     # Drag, rotated hit-test, corner resize, edge rotate, pinch & twist
    ├── eink-engine.js         # 4-color palette, crisp/Floyd-Steinberg quantization, 2-bit packing
    ├── qr-encoder.js          # Zero-dependency QR matrix encoder (Versions 1–6, ECC L)
    ├── ble-protocol.js        # CRC-16/MODBUS, packet framing, ACK parser, FW check
    ├── ble-manager.js         # Web Bluetooth GATT discovery, notifications, chunked upload
    └── widgets/
        ├── index.js           # Shared text fitting/truncation and template router
        ├── tasks.js           # Tasks widget renderer
        ├── status.js          # Status badge renderer
        ├── qr-ice.js          # QR code and ICE text card renderers
        └── photo.js           # Calibration pattern, image/text transforms, selection overlay
```
## Module Guide

### `js/eink-engine.js`
- Defines the 4 hardware 2-bit indices (`0` Black, `1` White, `2` Yellow, `3` Red).
- `quantizeCanvas(rawCtx, previewCtx, useDither)` converts the 200×200 offscreen canvas using either crisp threshold quantization (for text/QR/calibration) or Rec.601 Floyd-Steinberg error diffusion (for photos).
- `pack2BitImage(indices)` packs 40,000 indices into 10,000 MSB-first bytes.

### `js/qr-encoder.js`
- `encodeQRMatrix(text)` encodes UTF-8 payloads up to 134 bytes into masked QR matrices with Reed-Solomon error correction (Level L) and penalty-score mask selection.

### `js/ble-protocol.js`
- Pure protocol helpers: `crc16Modbus`, `buildImagePacket`, `parseAckNotification`, `checkFirmwareEncryption`, and `toHex`.
- Packets wrap chunks with `11 22 33 44` header, slot/length/packet metadata, `55 66 77 88` tail, and little-endian CRC-16/MODBUS.

### `js/ble-manager.js`
- `PhotoTagBleManager` wraps `navigator.bluetooth`, probes candidate services/characteristics (`FFF5` write, `FFF6` notify, optional `2A28` firmware and `2A19` battery), subscribes to ACKs, retries failed packets up to 3 times, and returns `true`/`false` from `uploadImage()` so slots are only saved on success.

### `js/storage.js`
- `localStorage` (`phototag.state.v1`): Stores active slot, BLE settings, and per-slot snapshots (saved only after a successful upload).
- `IndexedDB` (`phototag_studio_db`): Stores binary image data for slot auto-restore (`slot_1_current` / `slot_2_current`) plus named **Saved Photo Profiles**, and exposes `hasAnyPhotoRecord()` for first-time setup detection.

### `js/widgets/*`
- Each widget reads its corresponding DOM controls and draws onto a 200×200 context using `fitText` and `truncateText` from `js/widgets/index.js`.
- `photo.js` supports multi-line text overlays, independent text/background styles, image & text rotation, unified rotated bounding boxes, actual-size `(fit)` readout, and exposes `drawSelectionOverlay()` for rendering preview-only selection handles without baking them into the exported PNG or BLE payload.

### `js/canvas-gestures.js`
- `initCanvasGestures(previewCanvas, state, onRender)` tracks active pointers for single-finger dragging, rotated hit-testing (`text` vs. `photo`), desktop corner-handle resize (`nwse-resize`), desktop edge-drag rotation (distance-based in any direction), two-finger pinch-to-zoom + twist-to-rotate, and scroll-wheel zooming — all strictly scoped to the currently selected element.

### `js/app.js`
- Coordinates `state`, wires DOM events and presets, manages separate preview (`#slotIndex`) vs. upload (`#uploadSlotIndex`) slots and first-time-setup button disabling, renders the optional Roman numeral slot indicator (`I` / `II`) and local Bluefy App Store QR code, handles PNG export, validates URL param sync (`loadFromUrlParams()` / `buildShortcutUrl()`), and triggers `bleManager.uploadImage()`.