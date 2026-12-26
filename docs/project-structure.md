## Project Structure

```text
phototag-studio/
├── index.html                 # Markup and <script type="module"> entry
├── README.md                  # Project documentation
├── css/
│   └── styles.css             # Theme variables, layout, hardware mockup, controls
└── js/
    ├── app.js                 # State, UI wiring, presets, PNG export, URL param sync
    ├── canvas-gestures.js     # Pointer drag, hit-testing, pinch-to-zoom, wheel zoom
    ├── eink-engine.js         # 4-color palette, crisp/Floyd-Steinberg quantization, 2-bit packing
    ├── qr-encoder.js          # Zero-dependency QR matrix encoder (Versions 1–6, ECC L)
    ├── ble-protocol.js        # CRC-16/MODBUS, packet framing, ACK parser, FW check
    ├── ble-manager.js         # Web Bluetooth GATT discovery, notifications, chunked upload
    └── widgets/
        ├── index.js           # Shared text fitting/truncation and template router
        ├── tasks.js           # Tasks widget renderer
        ├── status.js          # Status badge renderer
        ├── qr-ice.js          # QR code and ICE text card renderers
        └── photo.js           # Calibration pattern, image transforms, selection overlay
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
- `PhotoTagBleManager` wraps `navigator.bluetooth`, probes candidate services/characteristics (`FFF5` write, `FFF6` notify, optional `2A28` firmware and `2A19` battery), subscribes to ACKs, and retries failed packets up to 3 times.

### `js/widgets/*`
- Each widget reads its corresponding DOM controls and draws onto a 200×200 context using `fitText` and `truncateText` from `js/widgets/index.js`.
- `photo.js` also exposes `drawSelectionOverlay` for rendering selection handles on the preview canvas without baking them into the exported PNG or BLE payload.

### `js/canvas-gestures.js`
- `initCanvasGestures(previewCanvas, state, onRender)` tracks active pointers for single-finger dragging, two-finger pinch scaling, element hit-testing (`text` vs. `photo`), and desktop wheel zooming.

### `js/app.js`
- Coordinates `state`, wires DOM events and presets, handles PNG export (temporarily hiding selection borders), manages `loadFromUrlParams()` / `buildShortcutUrl()`, and triggers `bleManager.uploadImage()`.