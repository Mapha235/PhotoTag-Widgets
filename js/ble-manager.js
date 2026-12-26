/**
 * Web Bluetooth Connection & Chunked Image Transfer Manager
 */
import {
  buildImagePacket,
  parseAckNotification,
  checkFirmwareEncryption,
  toHex
} from "./ble-protocol.js";

export class PhotoTagBleManager {
  constructor({ onLog, onStatusChange, onFirmware, onBattery, onProgress, onToast }) {
    this.onLog = onLog || (() => {});
    this.onStatusChange = onStatusChange || (() => {});
    this.onFirmware = onFirmware || (() => {});
    this.onBattery = onBattery || (() => {});
    this.onProgress = onProgress || (() => {});
    this.onToast = onToast || (() => {});

    this.bleDevice = null;
    this.gattServer = null;
    this.writeCharFFF5 = null;
    this.notifyCharFFF6 = null;
    this.pendingAckResolver = null;
    this.isTransferring = false;

    this._onNotifyFFF6 = this._onNotifyFFF6.bind(this);
  }

  get isConnected() {
    return Boolean(this.gattServer && this.gattServer.connected && this.writeCharFFF5);
  }

  _onNotifyFFF6(event) {
    const dv = event.target.value;
    const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
    this.onLog(`RX FFF6: ${toHex(bytes)}`);
    const parsed = parseAckNotification(bytes);
    if (parsed && this.pendingAckResolver) {
      const resolve = this.pendingAckResolver;
      this.pendingAckResolver = null;
      resolve(parsed);
    }
  }

  async _findCharacteristicsAcrossServices(server) {
    let services = [];
    try {
      services = await server.getPrimaryServices();
    } catch (_) {
      // Bluefy / iOS fallback: probe candidate Primary Service UUIDs individually
    }
    const candidateServiceUUIDs = [0xfff0, 0xd42d, 0xffe0, 0x180a, 0x180f];
    for (const uuid of candidateServiceUUIDs) {
      try {
        const svc = await server.getPrimaryService(uuid);
        if (svc && !services.some((s) => s.uuid === svc.uuid)) {
          services.push(svc);
        }
      } catch (_) {}
    }

    let cFFF5 = null, cFFF6 = null, c2A28 = null, c2A19 = null;
    for (const svc of services) {
      let chars = [];
      try {
        chars = await svc.getCharacteristics();
      } catch (_) {
        for (const cu of [0xfff5, 0xfff6, 0x2a28, 0x2a19]) {
          try {
            const c = await svc.getCharacteristic(cu);
            if (c) chars.push(c);
          } catch (_) {}
        }
      }
      for (const ch of chars) {
        const u = ch.uuid.toLowerCase();
        if (u.includes("fff5")) cFFF5 = ch;
        else if (u.includes("fff6")) cFFF6 = ch;
        else if (u.includes("2a28")) c2A28 = ch;
        else if (u.includes("2a19")) c2A19 = ch;
      }
    }
    return { cFFF5, cFFF6, c2A28, c2A19 };
  }

  async connect({ acceptAll = false } = {}) {
    if (!navigator.bluetooth) {
      alert(
        "Web Bluetooth is not supported in this browser.\n" +
        "• Android: Use Google Chrome.\n" +
        "• iPhone: Use 'Bluefy – Web BLE Browser' from the App Store."
      );
      return false;
    }

    try {
      const optionalServices = [
        0xfff0, 0xd42d, 0xffe0, 0x180a, 0x180f,
        "0000fff0-0000-1000-8000-00805f9b34fb",
        "0000d42d-0000-1000-8000-00805f9b34fb"
      ];
      const reqOpts = acceptAll
        ? { acceptAllDevices: true, optionalServices }
        : {
            filters: [
              { namePrefix: "Photo" },
              { namePrefix: "photo" },
              { services: [0xd42d] },
              { services: [0xfff0] }
            ],
            optionalServices
          };

      this.onLog("Opening Web Bluetooth picker...");
      this.bleDevice = await navigator.bluetooth.requestDevice(reqOpts);
      this.bleDevice.addEventListener("gattserverdisconnected", () => {
        this.onLog("BLE device disconnected.");
        this.writeCharFFF5 = null;
        this.notifyCharFFF6 = null;
        this.onStatusChange(false, "");
      });

      this.onLog(`Connecting GATT to "${this.bleDevice.name || this.bleDevice.id}"...`);
      this.gattServer = await this.bleDevice.gatt.connect();

      const { cFFF5, cFFF6, c2A28, c2A19 } = await this._findCharacteristicsAcrossServices(this.gattServer);
      if (!cFFF5 || !cFFF6) {
        throw new Error(
          "Could not find PhotoTag characteristics FFF5 / FFF6. Make sure you pressed the PhotoTag button to wake it."
        );
      }

      this.writeCharFFF5 = cFFF5;
      this.notifyCharFFF6 = cFFF6;

      this.onLog(
        `Found FFF5 (write=${cFFF5.properties.write}, writeNoResp=${cFFF5.properties.writeWithoutResponse}) & FFF6 (notify=${cFFF6.properties.notify})`
      );
      await this.notifyCharFFF6.startNotifications();
      this.notifyCharFFF6.addEventListener("characteristicvaluechanged", this._onNotifyFFF6);
      this.onLog("Subscribed to FFF6 ACK notifications.");

      // Optional Firmware Version (2A28)
      if (c2A28) {
        try {
          const dv = await c2A28.readValue();
          const fw = new TextDecoder()
            .decode(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength))
            .replace(/\0/g, "")
            .trim();
          const fwCheck = checkFirmwareEncryption(fw);
          this.onFirmware(fw, fwCheck.encrypted);
          if (fwCheck.encrypted) {
            this.onLog(`WARNING: Firmware "${fw}" enables native packet encryption (isParKey=true). Plain writes may be ignored.`);
          } else {
            this.onLog(`Firmware "${fw}" verified unencrypted (isParKey=false).`);
          }
        } catch (e) {
          this.onLog(`Note: Could not read 2A28 firmware string (${e.message})`);
        }
      }

      // Optional Battery Level (2A19)
      if (c2A19) {
        try {
          const dv = await c2A19.readValue();
          const bat = dv.getUint8(0);
          this.onBattery(bat);
          this.onLog(`Battery level: ${bat}%`);
        } catch (_) {}
      }

      this.onStatusChange(true, this.bleDevice.name || "Phototag");
      this.onToast("Connected to PhotoTag!");
      return true;
    } catch (err) {
      this.onLog(`Connect error: ${err.message}`);
      this.onToast(err.message);
      return false;
    }
  }

  async _writeBlePacket(characteristic, packet, writeMode) {
    if (writeMode === "noresp" || (writeMode === "auto" && characteristic.properties.writeWithoutResponse)) {
      if (characteristic.writeValueWithoutResponse) {
        await characteristic.writeValueWithoutResponse(packet);
        return;
      }
    }
    if (characteristic.writeValueWithResponse) {
      await characteristic.writeValueWithResponse(packet);
    } else {
      await characteristic.writeValue(packet);
    }
  }

  _waitForAck(timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingAckResolver = null;
        reject(new Error("ACK timeout (5s)"));
      }, timeoutMs);

      this.pendingAckResolver = (parsed) => {
        clearTimeout(timer);
        resolve(parsed);
      };
    });
  }

  async uploadImage(packedImage, { slotIndex = 1, chunkSize = 200, writeMode = "auto" } = {}) {
    if (this.isTransferring) return false;
    const totalBytes = packedImage.length; // 10000
    const totalPackets = Math.ceil(totalBytes / chunkSize);

    this.isTransferring = true;
    this.onProgress({ active: true, pct: 0, label: `Sending packet 0/${totalPackets}...` });
    this.onLog(`Starting upload: ${totalBytes} bytes in ${totalPackets} packets (slot=${slotIndex}, chunk=${chunkSize}B)...`);

    try {
      for (let pktIdx = 0; pktIdx < totalPackets; pktIdx++) {
        const offset = pktIdx * chunkSize;
        const end = Math.min(totalBytes, offset + chunkSize);
        const chunk = packedImage.subarray(offset, end);
        const pktNum = pktIdx + 1;
        const packet = buildImagePacket(chunk, slotIndex, totalBytes, pktNum);

        let success = false;
        for (let attempt = 0; attempt <= 3; attempt++) {
          const ackPromise = this._waitForAck(5000);
          if (pktIdx === 0 || pktIdx === totalPackets - 1 || attempt > 0) {
            this.onLog(`TX #${pktNum}/${totalPackets} (try ${attempt + 1}): ${toHex(packet, 18)}`);
          }
          await this._writeBlePacket(this.writeCharFFF5, packet, writeMode);
          try {
            const ack = await ackPromise;
            if (!ack.validCrc) {
              this.onLog(`WARN #${pktNum}: ACK CRC mismatch (rx=0x${ack.rxCrc.toString(16)}, calc=0x${ack.calcCrc.toString(16)})`);
            } else if (ack.code === 1) {
              success = true;
              break;
            } else {
              this.onLog(`WARN #${pktNum}: Device returned ${ack.codeName} (0x${ack.code.toString(16)})`);
            }
          } catch (timeoutErr) {
            this.onLog(`WARN #${pktNum}: ${timeoutErr.message} (retry ${attempt + 1}/3)`);
          }
        }

        if (!success) {
          throw new Error(`Transfer failed on packet ${pktNum}/${totalPackets} after 3 retries.`);
        }

        const pct = Math.round((pktNum / totalPackets) * 100);
        const label = pktNum === totalPackets
          ? "Refreshing E-Ink screen..."
          : `Packet ${pktNum}/${totalPackets} ACKed`;
        this.onProgress({ active: true, pct, label });
      }

      this.onLog("Upload 100% complete! PhotoTag E-Ink display is refreshing.");
      this.onToast("Widget pushed! E-Ink refreshing...");
      return true;
    } catch (err) {
      this.onLog(`ERROR: ${err.message}`);
      this.onProgress({ active: true, label: err.message });
      this.onToast(err.message);
      return false;
    } finally {
      this.isTransferring = false;
    }
  }
}
