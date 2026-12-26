/**
 * PhotoTag BLE Protocol Engine (Pure Functions: CRC-16/MODBUS, Framing, ACK, FW Check)
 */

export const RESPONSE_CODES = {
  1: "Success",
  2: "AddressError",
  3: "DataError",
  4: "HeaderError",
  5: "TailError",
  6: "CRCError"
};

/**
 * Exact CRC-16/MODBUS: init = 0xFFFF, reflected poly = 0xA001
 */
export function crc16Modbus(bytes, endOffset = bytes.length) {
  let crc = 0xffff;
  for (let i = 0; i < endOffset; i++) {
    crc ^= bytes[i] & 0xff;
    for (let b = 0; b < 8; b++) {
      crc = (crc & 1) !== 0 ? ((crc >>> 1) ^ 0xa001) : (crc >>> 1);
    }
  }
  return crc & 0xffff;
}

/**
 * Builds one framed image packet:
 *   [0..3]       11 22 33 44
 *   [4..5]       uint16BE(chunk.length + 10)
 *   [6..7]       uint16BE(slotIndex)          (1 = Main, 2 = Card)
 *   [8..11]      uint32BE(totalImageBytes)    (10000 = 0x00002710)
 *   [12..13]     uint16BE(packetNumber)       (1-based: 1..N)
 *   [14..15]     uint16BE(chunk.length)
 *   [16..15+N]   chunk bytes
 *   [16+N..19+N] 55 66 77 88
 *   [20+N..21+N] uint16LE(crc16Modbus)
 */
export function buildImagePacket(chunk, slotIndex, totalBytes, packetNumber) {
  const N = chunk.length;
  const pkt = new Uint8Array(22 + N);
  const view = new DataView(pkt.buffer);

  pkt[0] = 0x11; pkt[1] = 0x22; pkt[2] = 0x33; pkt[3] = 0x44;
  view.setUint16(4, N + 10, false);
  view.setUint16(6, slotIndex, false);
  view.setUint32(8, totalBytes, false);
  view.setUint16(12, packetNumber, false);
  view.setUint16(14, N, false);

  pkt.set(chunk, 16);

  const tailOff = 16 + N;
  pkt[tailOff]     = 0x55;
  pkt[tailOff + 1] = 0x66;
  pkt[tailOff + 2] = 0x77;
  pkt[tailOff + 3] = 0x88;

  const crc = crc16Modbus(pkt, tailOff + 4);
  pkt[tailOff + 4] = crc & 0xff;
  pkt[tailOff + 5] = (crc >>> 8) & 0xff;
  return pkt;
}

/**
 * Parses a 12-byte device ACK notification on 0xFFF6:
 *   11 22 33 44 | 01 | <code> | 55 66 77 88 | <crcL> <crcH>
 */
export function parseAckNotification(bytes) {
  if (!bytes || bytes.length < 12) return null;
  for (let i = 0; i <= bytes.length - 12; i++) {
    if (
      bytes[i] === 0x11 && bytes[i + 1] === 0x22 &&
      bytes[i + 2] === 0x33 && bytes[i + 3] === 0x44 &&
      bytes[i + 4] === 0x01 &&
      bytes[i + 6] === 0x55 && bytes[i + 7] === 0x66 &&
      bytes[i + 8] === 0x77 && bytes[i + 9] === 0x88
    ) {
      const rxCrc = (bytes[i + 10] & 0xff) | ((bytes[i + 11] & 0xff) << 8);
      const calcCrc = crc16Modbus(bytes.subarray(i, i + 10));
      if (rxCrc !== calcCrc) {
        return { validCrc: false, code: bytes[i + 5], rxCrc, calcCrc };
      }
      return {
        validCrc: true,
        code: bytes[i + 5],
        codeName: RESPONSE_CODES[bytes[i + 5]] || `Unknown(0x${bytes[i + 5].toString(16)})`
      };
    }
  }
  return null;
}

/**
 * Checks firmware encryption threshold:
 *   P30 -> encrypted if last 2 version components > 22 (e.g. P30-v0.2.1 => 21 => false)
 *   P31 -> encrypted if > 16
 *   P40 -> encrypted (true)
 */
export function checkFirmwareEncryption(verStr) {
  if (!verStr) return { encrypted: false };
  const m = verStr.match(/P(\d+).*?v(\d+(?:\.\d+)+)/i);
  if (!m) return { encrypted: false };
  const prod = parseInt(m[1], 10);
  const parts = m[2].split(".");
  if (parts.length < 2) return { encrypted: false };
  const subVer = parseInt(parts[parts.length - 2] + parts[parts.length - 1], 10);
  let encrypted = false;
  if (prod === 30) encrypted = subVer > 22;
  else if (prod === 31) encrypted = subVer > 16;
  else if (prod === 40) encrypted = true;
  return { prod, subVer, encrypted };
}

export function toHex(u8, max = 24) {
  const slice = u8.subarray(0, max);
  const s = Array.from(slice, (b) => b.toString(16).padStart(2, "0").toUpperCase()).join(" ");
  return u8.length > max ? `${s} … (${u8.length}B)` : s;
}
