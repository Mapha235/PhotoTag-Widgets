# Exporting & Seeding Widgets via URL (`save` Parameter)

PhotoTag Studio supports an **expert-only** `save` URL query parameter for pre-populating a browser's saved slot profile from a manually constructed URL. It is intentionally omitted from the UI and from **Copy Shortcut URL** (`buildShortcutUrl()`).

## Syntax

| Parameter | Values | Default | Description |
| --- | --- | --- | --- |
| `save` | `1` or `true` (case-insensitive) | `false` | When set alongside any widget/layout URL parameter, saves the loaded widget into the target slot (`slot`, or the currently active slot) in client-side storage. |

## Behavior

1. **Disabled by default:** If `save` is omitted or set to anything other than `1` / `true`, URL parameters only override the live preview without modifying saved profiles.
2. **Saves to `localStorage` & `IndexedDB`:** When `save=1` (or `save=true`) is present and at least one widget parameter is provided (e.g. `tpl`, `title`, `head`, `qr`, `pageNum`, etc.), `initApp()` calls `saveUploadedSlotProfile(activeSlot)`:
   - Writes the slot snapshot to `localStorage` (`phototag.state.v1`).
   - If an uploaded image (`dataUrl`) is active in memory, stores it in `IndexedDB` (`phototag_studio_db`) under `slot_<N>_current`.
   - Enables the slot selector (`#slotIndex`), **Load Selected PhotoTag Widget** (`#restoreSlotBtn`), and **Clear Saved Profiles** (`#resetSavedDataBtn`).
3. **Ignores bare `?slot=...`:** Passing only `?slot=2&save=1` with no widget parameters does **not** overwrite a slot with defaults.

## Examples

Save a QR setup widget into **Slot 2**:

```text
https://mapha235.github.io/PhotoTag-Widgets/?tpl=qr&slot=2&head=SETUP&qr=https://mapha235.github.io/PhotoTag-Widgets/&foot=SCAN+TO+EDIT&theme=black&save=1
```

Save a Status widget into **Slot 1** with the page indicator enabled:

```text
https://mapha235.github.io/PhotoTag-Widgets/?tpl=status&slot=1&banner=IN+MEETING&head=STANDUP&sub=Room+4B&foot=UNTIL+11:00&theme=red&pageNum=1&save=true
```

For all supported widget parameters, see [shortcuts-url-parameters.md](./shortcuts-url-parameters.md).

## Practical Caveats

- **Per-browser storage:** `localStorage` and `IndexedDB` are isolated per browser/app. On iOS, opening the link in **Safari** does not seed **Bluefy**—open the URL directly inside Bluefy if you want Bluefy to keep the saved slot.
- **QR code length limit:** The built-in QR encoder (`js/qr-encoder.js`) supports payloads up to ~134 bytes (Version 6, ECC L). Keep exported URLs inside QR codes short.
- **Custom images:** A 200×200 packed image (10,000 bytes) cannot fit inside a QR code or URL query string and are therefore not supported through the URL import option.
