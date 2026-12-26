# GREENMNKY PhotoTag Custom Productivity Widgets — Project Plan & Research Export

**Date:** December 26, 2026  
**Target Hardware:** GREENMNKY PhotoTag (1.54-inch 4-color E-Ink display, 200 × 200 px: Black, White, Red, Yellow; BLE 5.2; CR2032 battery; Apple Find My & Google Find Hub compatible)  
**Development / Test Device:** Google Pixel  
**Target Recipient Device:** iPhone 11 Pro (Gift)

---

## 1. Project Overview & Goals
* **Core Goal:** Keep 100% of the PhotoTag's native tracking features (Apple Find My) and official companion app functionality (`com.photo.phototag`), while adding a lightweight, cross-platform companion web app for custom productivity widgets.
* **Key Architectural Insight:** Location tracking is handled natively by iOS (Apple Find My) at the firmware/OS level, completely independent of the companion app's BLE display service. Replicating the BLE image upload protocol in a standalone Web Bluetooth app allows pushing custom widgets without interfering with tracking or requiring modifications to the official app.

---

## 2. Feasibility & Legal Summary
* **Technical Feasibility:** High. The display uses unencrypted or standard GATT writes to push 200 × 200 4-color bitmaps (2 bits per pixel).
  * **Two sanity checks before coding:**
    1. Confirm in `com.photo.phototag` (via JADX or Wireshark) that image chunks use plain framing rather than a challenge-response AES handshake.
    2. Confirm chunk/MTU behavior on iOS using the **Bluefy** Web BLE browser.
* **Legal Context (Germany / EU):** Under **§ 69e UrhG** (German Copyright Act implementing the EU Software Directive), analyzing/decompiling software you lawfully own to achieve **interoperability** with an independently created program is permitted, provided you do not bypass technical copy-protection/DRM (§ 95a UrhG), redistribute proprietary code/assets, or interfere with the Find My / Find Hub tracking network.

---

## 3. Cross-Platform Architecture (Pixel Testing → iPhone 11 Pro Delivery)
Because there is no iPhone 11 Pro available for pre-gift testing, a **single-page HTML/JS Web Bluetooth app** hosted over HTTPS (e.g., GitHub Pages) works identically on both devices:

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Widget Renderer** | HTML5 `<canvas>` (200 × 200 px) | Renders daily tasks, next meeting/status badges, or ICE/contact QR codes, then quantizes pixels strictly to `#000000`, `#FFFFFF`, `#FF0000`, `#FFFF00`. |
| **Protocol Encoder** | Vanilla JavaScript | Packs the 4-color pixels into the tag's 2-bit-per-pixel byte array with the exact start/chunk/commit framing. |
| **BLE Transport** | Web Bluetooth API (`navigator.bluetooth`) | Runs natively in **Google Chrome** on Pixel for testing, and in **Bluefy – Web BLE Browser** on the recipient's iPhone 11 Pro. |
| **Optional iOS Automation** | Apple Shortcuts | Pulls native iOS Reminders/Calendar items, passes them via URL query parameters (`?task1=...`), and launches Bluefy in one tap. |

---

## 4. Step-by-Step Implementation Guide

### Phase 1: Capture the BLE Protocol on Pixel
*Important: Do **not** complete Google Find Hub pairing on the Pixel so the PhotoTag remains unbound for the gift recipient.*
1. On the Pixel, enable **Developer options → Enable Bluetooth HCI snoop log**, then toggle Bluetooth Off and On.
2. Open the official **PhotoTag** app (`com.photo.phototag`), press the physical button on the PhotoTag to wake its BLE GATT service, and upload a high-contrast test image (e.g., pure black and red blocks).
3. Disable the Bluetooth HCI snoop log and extract the log via ADB:
   ```bash
   adb bugreport bugreport.zip
   ```
4. Open `FS/data/misc/bluetooth/logs/btsnoop_hci.log` in **Wireshark** with display filter `btatt` and record:
   * Service UUID and Write/Notify Characteristic UUIDs
   * Start-of-Image header bytes, chunk payload size, and End-of-Image commit bytes

### Phase 2: Confirm Image Format & Framing in APK
1. Pull the APK from the Pixel:
   ```bash
   adb shell pm path com.photo.phototag
   adb pull /data/app/.../base.apk phototag.apk
   ```
2. Open `phototag.apk` in **JADX-GUI** and search (`Ctrl+Shift+F`) for the Characteristic UUID found in Phase 1.
3. Verify the exact resolution (`200 × 200`), 2-bit color mapping (`Black`, `White`, `Red`, `Yellow`), scan direction (row-major vs. column-major), and check that no cryptographic handshake (`javax.crypto.Cipher`) blocks plain GATT writes.

### Phase 3: Build & Host the Web Bluetooth Widget App (`index.html`)
1. Build a single-page `index.html` containing:
   * Widget templates (e.g., **Top-3 Tasks**, **Focus/Status Badge**, **ICE/Contact QR Code**) drawn onto a `200 × 200` `<canvas>`.
   * A 4-color palette quantizer + 2-bit pixel packer matching Phase 2.
   * `navigator.bluetooth.requestDevice()` logic to connect, stream chunks, and send the commit packet.
2. Host `index.html` on **GitHub Pages** (HTTPS is required by Web Bluetooth).

### Phase 4: Test on Pixel & Hand Off to iPhone 11 Pro
1. **Pixel Test:** Open the GitHub Pages URL in **Chrome**, press the button on the PhotoTag, and verify the E-Ink screen updates cleanly.
2. **iPhone 11 Pro Gift Setup:**
   * Recipient pairs the PhotoTag in **Apple Find My** first so tracking binds to their Apple ID.
   * Recipient installs the official **PhotoTag** app (for standard photos/battery checks) and **Bluefy – Web BLE Browser** (free on iOS App Store).
   * Open the GitHub Pages URL in **Bluefy** and tap **Share → Add to Home Screen** (optionally paired with an Apple Shortcut for Reminders/Calendar).

---

## 5. Recommended Next Action for Antigravity
1. Run `adb bugreport` or `adb pull` for `com.photo.phototag` and place `btsnoop_hci.log` / `phototag.apk` into this workspace.
2. Have the Antigravity agent parse the GATT UUIDs and byte framing from the capture/APK and generate the `index.html` Web Bluetooth widget app.
