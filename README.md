# PhotoTag Widget Studio

A lightweight, zero-dependency Web Bluetooth companion app ([index.html](./index.html)) for pushing custom **200 × 200 4-color E-Ink** productivity widgets (Daily Tasks, Status Badges, QR codes, text-based ICE emergency cards, and dithered custom images) to the **GREENMNKY PhotoTag** without modifying firmware or interfering with **Apple Find My** or **Google Find Hub**.

- **Verified Hardware / Firmware:** `Phototag` (`P30-v0.2.1`, 1.54" 200 × 200 Black / White / Yellow / Red E-Ink)
- **Project Structure:** [docs/project-structure.md](./docs/project-structure.md)

> **Disclaimer:** This is an independent, unofficial interoperability tool and is not affiliated with, endorsed by, or supported by GREENMNKY, Apple, or any third-party hardware/software vendor. All trademarks belong to their respective owners and are used descriptively to indicate compatibility.

> **Important — Do Not Update Tag Firmware:**
> Firmware `P30-v0.2.1` uses plain, unencrypted BLE GATT writes. Newer OTA firmware versions (`> v0.2.2`) enable proprietary packet encryption (`libdeiakcore.so`). Do **not** run firmware updates inside the official PhotoTag app.

---

## Features
- **4 Widget Tabs:** `Tasks`, `Status`, `QR / ICE` (QR Code **or** eye-readable **ICE Text Card**), and `Image` (4-Color Calibration Pattern or Custom Image upload).
- **Custom Image Editor:** Separate **Image Editing** and **Text Editing** sections, multi-line text overlay with independent text/background styles (transparent, fitted pill, or full-width bar), mobile **pinch-to-zoom & two-finger twist-to-rotate**, desktop **corner-handle resize & edge-drag rotation**, and named **Saved Photo Profiles** stored locally in `IndexedDB`.
- **Dual-Slot Persistence:** Uploaded widgets are saved per slot in `localStorage`/`IndexedDB` with optional Roman numeral **Slot Indicators** (`I` / `II`) placed in any corner.

---

## Before Every BLE Connection
1. **Turn on Bluetooth** on your phone or PC and use a browser with **Web Bluetooth Low Energy (BLE)** support (**Google Chrome**, **Microsoft Edge**, or **Bluefy** on iPhone).
2. **Disconnect the official PhotoTag app** *(only if you have it installed)* by swiping it closed so it does not hold an active BLE connection to the tag.
3. **Press the physical button on the PhotoTag** right before tapping **Connect** — the tag sleeps to save its CR2032 battery and only advertises its BLE display service (`Phototag`) while awake.

---

## 1. Run Locally on Google Pixel (via USB + Chrome)

Web Bluetooth requires either `https://` or `http://localhost`. Using `adb reverse` lets Chrome on your Pixel access your PC's local server as `http://localhost:8080`:

1. Connect your Pixel via USB (with **USB debugging** enabled) and verify it is detected:
   ```powershell
   adb devices
   ```
2. Forward port `8080` from your Pixel to your PC:
   ```powershell
   adb reverse tcp:8080 tcp:8080
   ```
3. Start a local web server in `<project-root>`:
   ```powershell
   python -m http.server 8080
   ```
4. On your Pixel, open **Google Chrome** and navigate to:
   ```text
   http://localhost:8080
   ```
5. **Recommended First Test:**
   - Switch to the **Image** tab (`Test Image` / 4-Color Hardware Calibration Pattern).
   - Press the physical button on the PhotoTag to wake it.
   - Tap **Wake Tag & Connect BLE** and select **`Phototag`**.
   - Confirm the top status bar shows `FW: P30-v0.2.1 ✓` and battery percentage.
   - Tap **Upload Widget to E-Ink (Slot 1/2)** — after 50 packets (`100%`), the E-Ink screen will flash and refresh with the 4-color test card.

---

## 2. Run Locally on Desktop (Windows / macOS Chrome or Edge)

If your PC or Mac has Bluetooth LE:
1. Run inside `<path-to-project-root>`:
   ```powershell
   python -m http.server 8080
   ```
2. Open **`http://localhost:8080`** in Chromium based browser such as **Google Chrome**, **Microsoft Edge**, **Brave**.
3. Wake the PhotoTag, click **Wake Tag & Connect BLE**, and click **Upload Widget to E-Ink (Slot 1/2)**.

---

## 3. Deploy to GitHub Pages (HTTPS for Wireless & iPhone Use)

*(Note: [.gitignore](./.gitignore) automatically excludes `*.apk` and `logs/` so only clean project files are pushed.)*

1. Initialize Git and push to a new GitHub repository:
   ```powershell
   git init
   git add .
   git commit -m "Initial PhotoTag Widget Studio"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. On GitHub, go to **Settings → Pages → Build and deployment**, select **Deploy from a branch** (`main` / `/ (root)`), and click **Save**.
3. Your app will be live over HTTPS at:
   ```text
   https://<your-username>.github.io/<your-repo>/
   ```

---

## 4. iPhone Setup (Apple Find My + Bluefy + Shortcuts)

Safari on iOS does not expose Web Bluetooth, so iOS uses the free **Bluefy** Web BLE browser alongside native **Apple Find My**:

1. **Pair Tracking First:** Pair the PhotoTag in **Apple Find My** on the iPhone so location tracking binds to the recipient's Apple ID.
2. **Install Bluefy:** Download **Bluefy – Web BLE Browser** from the iOS App Store.
3. **Open Widget Studio:** Open your `https://<your-username>.github.io/<your-repo>/` URL in Bluefy (bookmark it for quick access).
4. **Dual-Slot Workflow:**
   - Under **Upload Options** (expanded by default), choose **Target PhotoTag Slot (Upload Destination)** (`Slot 1` or `Slot 2`) and optionally enable **Show Slot Indicator** (`I` / `II`) in any corner (`Top left`, `Top right`, `Bottom left`, `Bottom right`).
   - Under the preview, **Preview Saved Profile**, **Restore**, and **Clear Saved Profiles** let you reload or clear previously uploaded slots (disabled on first-time setup until a widget is uploaded).
5. **Optional Apple Shortcuts Automation:** Pass Reminders or Calendar events via URL query parameters and open the URL in Bluefy:
   - **Tasks:** `?tpl=tasks&slot=1&pageNum=1&pagePos=bottom-right&title=TODAY&date=DEC+26&t1=Ship+roadmap&hot1=1&t2=Dentist+14:00&t3=Pick+up+parcel`
   - **Status Badge:** `?tpl=status&banner=DO+NOT+DISTURB&head=DEEP+FOCUS&sub=Heads+down&foot=BACK+15:30&theme=red`
   - **QR Code:** `?tpl=qr&mode=qr&head=IF+FOUND&qr=tel:+4915100000000&foot=CALL+OWNER&theme=red`
   - **ICE Text Card:** `?tpl=qr&mode=text&head=MEDICAL+ALERT&theme=yellow&name=JANE+DOE&phone=+49+151+00000000&med=BLOOD:+O%2B&foot=CALL+NOW`
   *(You can also configure any widget in the UI and tap **Copy Shortcut URL** to get a ready-made link.)*

---

## Troubleshooting

- **`Phototag` does not appear in the Bluetooth picker:**
  - Make sure **Bluetooth is turned on** and *(if installed)* the official **PhotoTag** app is force-closed (a BLE peripheral only advertises when not already connected).
  - Press the physical button on the PhotoTag right before tapping **Connect**.
  - If needed, open **How to Connect & Device Guide** at the top of the page (auto-expanded on first-time setup) and check **Show all BLE devices in picker**.
- **Transfer stalls or fails on iOS / Bluefy:**
  - Open **BLE Transfer Options (Expert)** above **Upload Widget to E-Ink (Slot 1/2)**, change **BLE Payload Chunk Size** from `200 Bytes` to **`160 Bytes (iOS MTU Safe)`**, and retry.
