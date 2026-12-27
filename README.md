# PhotoTag Widget Studio

A lightweight, zero-dependency Web Bluetooth companion app ([index.html](./index.html)) for pushing custom **200 × 200 4-color E-Ink** productivity widgets (Daily Tasks, Focus/Status Badges, crisp QR/ICE cards, and dithered photos) to the **GREENMNKY PhotoTag** without modifying firmware or interfering with **Apple Find My** or **Google Find Hub**.

- **Verified Hardware / Firmware:** `Phototag` (`P30-v0.2.1`, 1.54" 200 × 200 Black / White / Yellow / Red E-Ink)
- **Project Structure:** [docs/project-structure.md](./docs/project-structure.md)

> **Disclaimer:** This is an independent, unofficial interoperability tool and is not affiliated with, endorsed by, or supported by GREENMNKY, Apple, or any third-party hardware/software vendor. All trademarks belong to their respective owners and are used descriptively to indicate compatibility.

> **Important — Do Not Update Tag Firmware:**
> Firmware `P30-v0.2.1` uses plain, unencrypted BLE GATT writes. Newer OTA firmware versions (`> v0.2.2`) enable proprietary packet encryption (`libdeiakcore.so`). Do **not** run firmware updates inside the official PhotoTag app.

---

## Before Every BLE Connection
1. **Disconnect the official PhotoTag app** (swipe it closed on your phone) so it does not hold an active BLE connection to the tag.
2. **Press the physical button on the PhotoTag** right before tapping **Connect** — the tag sleeps to save its CR2032 battery and only advertises its BLE display service (`Phototag`) while awake.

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
   - Switch to the **Image** tab (`4-Color Hardware Calibration Pattern`).
   - Press the physical button on the PhotoTag to wake it.
   - Tap **1. Wake Tag & Connect BLE** and select **`Phototag`**.
   - Confirm the top status bar shows `FW: P30-v0.2.1 ✓` and battery percentage.
   - Tap **2. Push Widget to E-Ink** — after 50 packets (`100%`), the E-Ink screen will flash and refresh with the 4-color test card.

---

## 2. Run Locally on Desktop (Windows / macOS Chrome or Edge)

If your PC or Mac has Bluetooth LE:
1. Run inside `<path-to-project-root>`:
   ```powershell
   python -m http.server 8080
   ```
2. Open **`http://localhost:8080`** in Chromium based browser such as **Google Chrome**, **Microsoft Edge**, **Brave**.
3. Wake the PhotoTag, click **1. Wake Tag & Connect BLE**, and push your widget.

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
4. **Dual-Slot Workflow:** Use the **Target PhotoTag Slot** dropdown directly under the preview to switch between **Slot 1 (Main Screen)** and **Slot 2 (Card Screen)** so a personal photo or ICE QR code stays in one slot while daily tasks update in the other. Slots are saved automatically on successful upload; click **Restore** next to the dropdown to reload a slot's last uploaded state.
5. **Optional Apple Shortcuts Automation:** Pass Reminders or Calendar events via URL query parameters and open the URL in Bluefy:
   - **Tasks:** `?tpl=tasks&title=TODAY&date=DEC+26&t1=Ship+roadmap&hot1=1&t2=Dentist+14:00&t3=Pick+up+parcel`
   - **Focus Badge:** `?tpl=status&banner=DO+NOT+DISTURB&head=DEEP+FOCUS&sub=Heads+down&foot=BACK+15:30&theme=red`
   - **QR / ICE Card:** `?tpl=qr&head=IF+FOUND&qr=tel:+4915100000000&foot=CALL+OWNER&theme=red`
   *(You can also configure any widget in the UI and tap **Copy Shortcut URL** to get a ready-made link.)*

---

## Troubleshooting

- **`Phototag` does not appear in the Bluetooth picker:**
  - Make sure the official **PhotoTag** app is force-closed (a BLE peripheral only advertises when not already connected).
  - Press the physical button on the PhotoTag right before tapping **Connect**.
  - If needed, open **iPhone & Connection Guide (Bluefy + Shortcuts)** under **1. Wake Tag & Connect BLE** and check **Show all BLE devices in picker**.
- **Transfer stalls or fails on iOS / Bluefy:**
  - Open **Upload & BLE Transfer Options** directly under **2. Upload Widget to E-Ink**, change **BLE Payload Chunk Size** from `200 Bytes` to **`160 Bytes (iOS MTU Safe)`**, and retry.
