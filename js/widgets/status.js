import { DRAW } from "../eink-engine.js";
import { fitText } from "./index.js";

export function renderStatusWidget(ctx) {
  const banner = (document.getElementById("stBanner").value || "STATUS").trim().toUpperCase();
  const head = (document.getElementById("stHeadline").value || "FOCUS").trim().toUpperCase();
  const sub = (document.getElementById("stSub").value || "").trim();
  const foot = (document.getElementById("stFooter").value || "").trim().toUpperCase();
  const theme = document.getElementById("stTheme").value;

  const isPoster = theme === "poster";
  ctx.fillStyle = isPoster ? DRAW.YELLOW : DRAW.WHITE;
  ctx.fillRect(0, 0, 200, 200);

  ctx.strokeStyle = DRAW.BLACK;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 196, 196);

  const hdrBg = theme === "red" ? DRAW.RED : theme === "yellow" ? DRAW.YELLOW : DRAW.BLACK;
  const hdrFg = theme === "yellow" ? DRAW.BLACK : (isPoster ? DRAW.YELLOW : DRAW.WHITE);
  ctx.fillStyle = hdrBg;
  ctx.fillRect(4, 4, 192, 36);

  ctx.fillStyle = hdrFg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitText(ctx, banner, 180, 15, 11, "900");
  ctx.fillText(banner, 100, 22);

  if (theme !== "yellow" && !isPoster) {
    ctx.fillStyle = theme === "red" ? DRAW.YELLOW : DRAW.RED;
    ctx.fillRect(4, 40, 192, 5);
  } else {
    ctx.fillStyle = DRAW.BLACK;
    ctx.fillRect(4, 40, 192, 3);
  }

  const words = head.split(/\s+/).filter(Boolean);
  let lines = [head];
  if (words.length >= 2 && head.length > 10) {
    const mid = Math.ceil(words.length / 2);
    lines = [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
  }

  ctx.fillStyle = DRAW.BLACK;
  if (lines.length === 1) {
    fitText(ctx, lines[0], 178, 28, 16, "900");
    ctx.fillText(lines[0], 100, sub ? 88 : 102);
  } else {
    const p1 = fitText(ctx, lines[0], 178, 25, 15, "900");
    const p2 = fitText(ctx, lines[1], 178, 25, 15, "900");
    const px = Math.min(p1, p2);
    ctx.font = `900 ${px}px -apple-system, "Segoe UI", Arial, sans-serif`;
    ctx.fillText(lines[0], 100, sub ? 74 : 86);
    ctx.fillText(lines[1], 100, sub ? 74 + px + 4 : 86 + px + 4);
  }

  if (sub) {
    ctx.fillStyle = isPoster ? DRAW.BLACK : DRAW.RED;
    fitText(ctx, sub, 178, 15, 11, "800");
    ctx.fillText(sub, 100, 134);
  }

  if (foot) {
    const pillBg = isPoster ? DRAW.RED : (theme === "red" ? DRAW.BLACK : DRAW.YELLOW);
    const pillFg = isPoster ? DRAW.WHITE : (theme === "red" ? DRAW.YELLOW : DRAW.BLACK);
    ctx.fillStyle = pillBg;
    ctx.fillRect(14, 156, 172, 28);
    ctx.strokeStyle = DRAW.BLACK;
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 156, 172, 28);
    ctx.fillStyle = pillFg;
    fitText(ctx, foot, 158, 14, 10, "900");
    ctx.fillText(foot, 100, 170);
  }
}
