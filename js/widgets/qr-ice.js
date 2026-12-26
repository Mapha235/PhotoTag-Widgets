import { DRAW } from "../eink-engine.js";
import { encodeQRMatrix } from "../qr-encoder.js";
import { fitText } from "./index.js";

export function renderIceTextCard(ctx) {
  const hdr = (document.getElementById("iceTextHeader").value || "EMERGENCY • ICE").trim().toUpperCase();
  const theme = document.getElementById("iceTextTheme").value;
  const name = document.getElementById("iceName").value.trim();
  const phone = document.getElementById("icePhone").value.trim();
  const line2 = document.getElementById("iceLine2").value.trim();
  const addr = document.getElementById("iceAddress").value.trim();
  const med = document.getElementById("iceMedical").value.trim();
  const foot = document.getElementById("iceTextFooter").value.trim().toUpperCase();

  ctx.fillStyle = DRAW.WHITE;
  ctx.fillRect(0, 0, 200, 200);

  ctx.strokeStyle = theme === "red" ? DRAW.RED : DRAW.BLACK;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 198, 198);

  const topH = 34;
  const hdrBg = theme === "red" ? DRAW.RED : theme === "yellow" ? DRAW.YELLOW : DRAW.BLACK;
  const hdrFg = theme === "yellow" ? DRAW.BLACK : DRAW.WHITE;
  ctx.fillStyle = hdrBg;
  ctx.fillRect(0, 0, 200, topH);

  ctx.fillStyle = hdrFg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitText(ctx, hdr, 186, 15, 10, "900");
  ctx.fillText(hdr, 100, topH / 2 + 1);

  ctx.fillStyle = theme === "red" ? DRAW.YELLOW : theme === "yellow" ? DRAW.BLACK : DRAW.RED;
  ctx.fillRect(2, topH, 196, 3);

  const botH = foot ? 22 : 2;
  if (foot) {
    ctx.fillStyle = DRAW.BLACK;
    ctx.fillRect(0, 200 - botH, 200, botH);
    ctx.fillStyle = theme === "red" ? DRAW.YELLOW : DRAW.WHITE;
    fitText(ctx, foot, 188, 11, 9, "800");
    ctx.fillText(foot, 100, 200 - botH / 2 + 1);
  }

  const blocks = [];
  if (name)  blocks.push({ kind: "name",  text: name });
  if (phone) blocks.push({ kind: "phone", text: phone });
  if (line2) blocks.push({ kind: "line2", text: line2 });
  if (addr)  blocks.push({ kind: "addr",  text: addr });
  if (med)   blocks.push({ kind: "med",   text: med });

  const bodyTop = topH + 6;
  const bodyBot = 200 - botH - 3;
  const availH = bodyBot - bodyTop;

  if (blocks.length === 0) {
    ctx.fillStyle = DRAW.BLACK;
    ctx.font = `900 15px -apple-system, "Segoe UI", Arial, sans-serif`;
    ctx.fillText("ENTER ICE DETAILS", 100, bodyTop + availH / 2);
    return;
  }

  const spacious = blocks.length <= 2;
  const slotH = availH / blocks.length;

  blocks.forEach((b, idx) => {
    const cy = Math.round(bodyTop + idx * slotH + slotH / 2);

    if (b.kind === "name") {
      ctx.fillStyle = DRAW.BLACK;
      fitText(ctx, b.text.toUpperCase(), 184, spacious ? 21 : 17, 11, "900");
      ctx.fillText(b.text.toUpperCase(), 100, cy);
    } else if (b.kind === "phone") {
      const boxH = Math.min(Math.floor(slotH - 2), spacious ? 38 : 30);
      const by = Math.round(cy - boxH / 2);
      ctx.fillStyle = DRAW.YELLOW;
      ctx.fillRect(6, by, 188, boxH);
      ctx.strokeStyle = DRAW.BLACK;
      ctx.lineWidth = 2;
      ctx.strokeRect(7, by + 1, 186, boxH - 2);

      ctx.fillStyle = DRAW.BLACK;
      fitText(ctx, b.text, 176, spacious ? 19 : 16, 11, "900");
      ctx.fillText(b.text, 100, cy + 1);
    } else if (b.kind === "line2") {
      ctx.fillStyle = DRAW.BLACK;
      fitText(ctx, b.text, 184, spacious ? 16 : 13, 10, "800");
      ctx.fillText(b.text, 100, cy);
    } else if (b.kind === "addr") {
      const boxH = Math.min(Math.floor(slotH - 2), 24);
      const by = Math.round(cy - boxH / 2);
      ctx.fillStyle = DRAW.WHITE;
      ctx.fillRect(6, by, 188, boxH);
      ctx.strokeStyle = DRAW.BLACK;
      ctx.lineWidth = 1;
      ctx.strokeRect(6.5, by + 0.5, 187, boxH - 1);
      ctx.fillStyle = DRAW.BLACK;
      fitText(ctx, b.text, 178, 13, 8, "800");
      ctx.fillText(b.text, 100, cy + 1);
    } else if (b.kind === "med") {
      const medUpper = b.text.toUpperCase();
      const boxH = Math.min(Math.floor(slotH - 2), 24);
      const by = Math.round(cy - boxH / 2);
      ctx.fillStyle = DRAW.RED;
      ctx.fillRect(6, by, 188, boxH);
      ctx.fillStyle = DRAW.WHITE;
      fitText(ctx, medUpper, 178, 13, 9, "900");
      ctx.fillText(medUpper, 100, cy + 1);
    }
  });
}

export function renderQRWidget(ctx, iceDisplayMode) {
  if (iceDisplayMode === "text") {
    renderIceTextCard(ctx);
    return;
  }
  const hdr = (document.getElementById("qrHeader").value || "SCAN ME").trim().toUpperCase();
  const payload = document.getElementById("qrPayload").value.trim() || "https://example.com";
  const foot = (document.getElementById("qrFooter").value || "").trim().toUpperCase();
  const theme = document.getElementById("qrTheme").value;

  ctx.fillStyle = DRAW.WHITE;
  ctx.fillRect(0, 0, 200, 200);

  const topH = hdr ? 26 : 4;
  const botH = foot ? 22 : 4;

  if (hdr) {
    ctx.fillStyle = theme === "red" ? DRAW.RED : theme === "yellow" ? DRAW.YELLOW : DRAW.BLACK;
    ctx.fillRect(0, 0, 200, topH);
    ctx.fillStyle = theme === "yellow" ? DRAW.BLACK : DRAW.WHITE;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitText(ctx, hdr, 188, 13, 10, "900");
    ctx.fillText(hdr, 100, topH / 2 + 1);
  }

  if (foot) {
    ctx.fillStyle = DRAW.BLACK;
    ctx.fillRect(0, 200 - botH, 200, botH);
    ctx.fillStyle = theme === "red" ? DRAW.YELLOW : DRAW.WHITE;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitText(ctx, foot, 188, 11, 9, "800");
    ctx.fillText(foot, 100, 200 - botH / 2);
  }

  const qr = encodeQRMatrix(payload);
  const hintEl = document.getElementById("qrInfoHint");
  if (!qr) {
    hintEl.textContent = "Payload too long (max 134 UTF-8 bytes for Version 6 QR).";
    ctx.fillStyle = DRAW.RED;
    ctx.font = "800 14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("QR TEXT TOO LONG", 100, 100);
    return;
  }

  const avail = 200 - topH - botH;
  const scale = Math.max(2, Math.floor((avail - 8) / qr.size));
  const qrPx = qr.size * scale;
  const startX = Math.floor((200 - qrPx) / 2);
  const startY = topH + Math.floor((avail - qrPx) / 2);

  hintEl.textContent = `QR Version ${qr.version} (${qr.size}×${qr.size}), ${scale}×${scale} px per module — razor-sharp E-Ink scan.`;

  ctx.fillStyle = DRAW.BLACK;
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        ctx.fillRect(startX + c * scale, startY + r * scale, scale, scale);
      }
    }
  }
}
