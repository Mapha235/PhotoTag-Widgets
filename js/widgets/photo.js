import { DRAW } from "../eink-engine.js";
import { fitText } from "./index.js";

export function drawSelectionOverlay(previewCtx, state) {
  if (state.activeTemplate !== "photo" || state.photoSourceMode !== "upload" || !state.uploadedImg) {
    return;
  }
  const sel = document.getElementById("imgSelectedEl").value;
  if (sel === "none") return;

  previewCtx.save();
  previewCtx.strokeStyle = "#38bdf8";
  previewCtx.lineWidth = 1.5;
  previewCtx.setLineDash([4, 3]);

  const box = sel === "text" ? state.lastTextBox : sel === "photo" ? state.lastPhotoBox : null;
  if (box) {
    previewCtx.translate(box.cx, box.cy);
    previewCtx.rotate(box.rotRad || 0);
    previewCtx.strokeRect(-box.w / 2 + 0.5, -box.h / 2 + 0.5, box.w - 1, box.h - 1);
    previewCtx.setLineDash([]);
    previewCtx.fillStyle = "#38bdf8";
    for (const [hx, hy] of [[-box.w / 2, -box.h / 2], [box.w / 2, -box.h / 2], [-box.w / 2, box.h / 2], [box.w / 2, box.h / 2]]) {
      previewCtx.fillRect(hx - 3, hy - 3, 6, 6);
    }
  }
  previewCtx.restore();
}

export function renderCalibrationOrImage(ctx, state) {
  if (state.photoSourceMode === "calib" || !state.uploadedImg) {
    ctx.fillStyle = DRAW.BLACK;
    ctx.fillRect(0, 0, 100, 100);
    ctx.fillStyle = DRAW.WHITE;
    ctx.fillRect(100, 0, 100, 100);
    ctx.fillStyle = DRAW.YELLOW;
    ctx.fillRect(0, 100, 100, 100);
    ctx.fillStyle = DRAW.RED;
    ctx.fillRect(100, 100, 100, 100);

    ctx.strokeStyle = DRAW.RED;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 198, 198);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 14px -apple-system, "Segoe UI", Arial, sans-serif`;

    ctx.fillStyle = DRAW.WHITE;
    ctx.fillText("00 BLACK", 50, 44);
    ctx.fillStyle = DRAW.YELLOW;
    ctx.fillText("TL (0,0)", 50, 64);

    ctx.fillStyle = DRAW.BLACK;
    ctx.fillText("01 WHITE", 150, 44);
    ctx.fillStyle = DRAW.RED;
    ctx.fillText("TR (199,0)", 150, 64);

    ctx.fillStyle = DRAW.BLACK;
    ctx.fillText("10 YELLOW", 50, 144);
    ctx.fillText("BL (0,199)", 50, 164);

    ctx.fillStyle = DRAW.WHITE;
    ctx.fillText("11 RED", 150, 144);
    ctx.fillStyle = DRAW.YELLOW;
    ctx.fillText("BR (199,199)", 150, 164);

    ctx.fillStyle = DRAW.WHITE;
    ctx.fillRect(54, 84, 92, 32);
    ctx.strokeStyle = DRAW.BLACK;
    ctx.lineWidth = 3;
    ctx.strokeRect(54, 84, 92, 32);
    ctx.fillStyle = DRAW.BLACK;
    ctx.font = `900 13px -apple-system, "Segoe UI", Arial, sans-serif`;
    ctx.fillText("↑ TOP 200px", 100, 100);
    return false;
  }

  const fit = document.getElementById("imgFit").value;
  const useDither = document.getElementById("imgDither").value === "dither";
  const zoom = parseFloat(document.getElementById("imgZoom").value) || 1;
  const rotDeg = parseFloat(document.getElementById("imgRot").value) || 0;
  const rotRad = (rotDeg * Math.PI) / 180;
  const rawCaption = document.getElementById("imgCaption").value.replace(/\r/g, "");
  const captionLines = rawCaption.split("\n");
  const hasCaption = captionLines.some((l) => l.trim().length > 0);
  const textStyle = document.getElementById("imgTextStyle").value;
  const bgStyle = document.getElementById("imgBgStyle").value;
  const textSize = parseInt(document.getElementById("imgTextSize").value, 10) || 16;
  const textRotDeg = parseFloat(document.getElementById("imgTextRot")?.value) || 0;
  const textRotRad = (textRotDeg * Math.PI) / 180;

  document.getElementById("imgZoomVal").textContent = `${zoom.toFixed(2)}×`;
  document.getElementById("imgRotVal").textContent = `${Math.round(rotDeg)}°`;
  document.getElementById("imgTextSizeVal").textContent = `${textSize}px`;
  const textRotValEl = document.getElementById("imgTextRotVal");
  if (textRotValEl) textRotValEl.textContent = `${Math.round(textRotDeg)}°`;

  ctx.fillStyle = DRAW.WHITE;
  ctx.fillRect(0, 0, 200, 200);

  const iw = state.uploadedImg.width;
  const ih = state.uploadedImg.height;
  const baseScale = fit === "cover"
    ? Math.max(200 / iw, 200 / ih)
    : Math.min(200 / iw, 200 / ih);
  const dw = iw * baseScale * zoom;
  const dh = ih * baseScale * zoom;

  state.lastPhotoBox = { cx: 100 + state.imgOffsetX, cy: 100 + state.imgOffsetY, w: dw, h: dh, rotRad };

  ctx.save();
  ctx.translate(100 + state.imgOffsetX, 100 + state.imgOffsetY);
  ctx.rotate(rotRad);
  ctx.filter = "contrast(1.12) saturate(1.2)";
  ctx.drawImage(state.uploadedImg, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
  ctx.filter = "none";

  state.lastTextBox = null;
  if (hasCaption) {
    // Trim leading/trailing completely empty lines while keeping intentional blank lines between text
    while (captionLines.length > 0 && captionLines[0].trim() === "") captionLines.shift();
    while (captionLines.length > 0 && captionLines[captionLines.length - 1].trim() === "") captionLines.pop();

    const TEXT_MAP = {
      "black-outline":  { fg: DRAW.BLACK,  stroke: DRAW.WHITE },
      "white-outline":  { fg: DRAW.WHITE,  stroke: DRAW.BLACK },
      "yellow-outline": { fg: DRAW.YELLOW, stroke: DRAW.BLACK },
      "red-outline":    { fg: DRAW.RED,    stroke: DRAW.WHITE },
      "black":          { fg: DRAW.BLACK,  stroke: null },
      "white":          { fg: DRAW.WHITE,  stroke: null },
      "yellow":         { fg: DRAW.YELLOW, stroke: null },
      "red":            { fg: DRAW.RED,    stroke: null }
    };
    const BG_MAP = {
      "transparent": { bg: null,        fullWidth: false },
      "full-black":  { bg: DRAW.BLACK,  fullWidth: true },
      "full-white":  { bg: DRAW.WHITE,  fullWidth: true },
      "full-yellow": { bg: DRAW.YELLOW, fullWidth: true },
      "full-red":    { bg: DRAW.RED,    fullWidth: true },
      "pill-black":  { bg: DRAW.BLACK,  fullWidth: false },
      "pill-white":  { bg: DRAW.WHITE,  fullWidth: false },
      "pill-yellow": { bg: DRAW.YELLOW, fullWidth: false },
      "pill-red":    { bg: DRAW.RED,    fullWidth: false }
    };
    const ts = TEXT_MAP[textStyle] || TEXT_MAP["black-outline"];
    const bs = BG_MAP[bgStyle] || BG_MAP["transparent"];
    const posPreset = document.getElementById("imgTextPos").value;

    let px = textSize;
    for (const line of captionLines) {
      if (line.trim().length > 0) {
        px = Math.min(px, fitText(ctx, line, 188, textSize, 9, "900"));
      }
    }
    // Keep UI readout matched with actual rendered text size
    document.getElementById("imgTextSizeVal").textContent = px < textSize ? `${px}px (fit)` : `${px}px`;
    ctx.font = `900 ${px}px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif`;

    let maxLineW = 0;
    for (const line of captionLines) {
      maxLineW = Math.max(maxLineW, ctx.measureText(line).width);
    }
    const textW = Math.ceil(maxLineW);
    const lineH = Math.round(px * 1.2);
    const totalTextH = captionLines.length * lineH;
    const boxH = Math.max(22, totalTextH + 10);

    let drawY = state.imgTextY;
    if (bs.fullWidth) {
      if (posPreset === "top") drawY = Math.round(boxH / 2);
      else if (posPreset === "bottom") drawY = Math.round(200 - boxH / 2);
      else if (posPreset === "center") drawY = 100;
      else drawY = Math.max(Math.round(boxH / 2), Math.min(Math.round(200 - boxH / 2), Math.round(state.imgTextY)));
    }

    const boxW = bs.fullWidth ? 200 : Math.min(196, textW + 16);
    const textDrawX = bs.fullWidth && posPreset !== "custom" ? 100 : state.imgTextX;
    state.lastTextBox = { cx: textDrawX, cy: drawY, w: boxW, h: boxH, rotRad: textRotRad };

    ctx.save();
    ctx.translate(textDrawX, drawY);
    ctx.rotate(textRotRad);

    if (bs.bg) {
      ctx.fillStyle = bs.bg;
      ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const firstLineY = -totalTextH / 2 + lineH / 2 + 1;

    captionLines.forEach((line, i) => {
      if (!line) return;
      const ly = firstLineY + i * lineH;
      if (ts.stroke) {
        ctx.lineWidth = 3;
        ctx.lineJoin = "round";
        ctx.strokeStyle = ts.stroke;
        ctx.strokeText(line, 0, ly);
      }
      ctx.fillStyle = ts.fg;
      ctx.fillText(line, 0, ly);
    });
    ctx.restore();
  }
  return useDither;
}
