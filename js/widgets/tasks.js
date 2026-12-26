import { DRAW } from "../eink-engine.js";
import { fitText, truncateText } from "./index.js";

export function renderTasksWidget(ctx) {
  const title = (document.getElementById("tasksTitle").value || "TODAY").trim().toUpperCase();
  const dateStr = (document.getElementById("tasksDate").value || "").trim().toUpperCase();
  const theme = document.getElementById("tasksTheme").value;
  const footer = (document.getElementById("tasksFooter").value || "").trim().toUpperCase();

  ctx.fillStyle = DRAW.WHITE;
  ctx.fillRect(0, 0, 200, 200);

  // Header bar (36px tall)
  const hdrBg = theme === "red" ? DRAW.RED : theme === "yellow" ? DRAW.YELLOW : DRAW.BLACK;
  const hdrFg = theme === "yellow" ? DRAW.BLACK : DRAW.WHITE;
  ctx.fillStyle = hdrBg;
  ctx.fillRect(0, 0, 200, 36);

  // Date badge on right
  let badgeW = 0;
  if (dateStr) {
    ctx.font = `800 12px -apple-system, "Segoe UI", Arial, sans-serif`;
    badgeW = Math.ceil(ctx.measureText(dateStr).width) + 14;
    const badgeBg = theme === "black" ? DRAW.YELLOW : theme === "red" ? DRAW.WHITE : DRAW.BLACK;
    const badgeFg = theme === "yellow" ? DRAW.YELLOW : DRAW.BLACK;
    ctx.fillStyle = badgeBg;
    ctx.fillRect(200 - badgeW - 7, 7, badgeW, 22);
    ctx.fillStyle = badgeFg;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(dateStr, 200 - 7 - badgeW / 2, 18);
  }

  ctx.fillStyle = hdrFg;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  fitText(ctx, title, 184 - badgeW, 18, 12, "900");
  ctx.fillText(title, 9, 19);

  // Collect non-empty tasks
  const tasks = [];
  for (let i = 1; i <= 4; i++) {
    const txt = document.getElementById(`t${i}Text`).value.trim();
    if (txt) {
      tasks.push({
        text: txt,
        done: document.getElementById(`t${i}Done`).checked,
        hot: document.getElementById(`t${i}Hot`).classList.contains("hot")
      });
    }
  }

  const bottomReserve = footer ? 24 : 6;
  const listTop = 42;
  const availH = 200 - listTop - bottomReserve;
  const rowH = tasks.length > 0 ? Math.min(36, Math.floor(availH / tasks.length)) : 32;

  if (tasks.length === 0) {
    ctx.fillStyle = DRAW.BLACK;
    ctx.font = `800 15px -apple-system, "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("ALL CLEAR ✓", 100, 110);
  }

  tasks.forEach((t, idx) => {
    const yTop = listTop + idx * rowH;
    const yMid = yTop + Math.floor(rowH / 2);

    if (t.hot && !t.done) {
      ctx.fillStyle = DRAW.YELLOW;
      ctx.fillRect(5, yTop + 1, 190, rowH - 3);
    }

    const bx = 10;
    const by = yMid - 8;
    if (t.done) {
      ctx.fillStyle = DRAW.BLACK;
      ctx.fillRect(bx, by, 16, 16);
      ctx.strokeStyle = DRAW.WHITE;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx + 3, by + 8);
      ctx.lineTo(bx + 7, by + 12);
      ctx.lineTo(bx + 13, by + 4);
      ctx.stroke();
    } else {
      ctx.fillStyle = DRAW.WHITE;
      ctx.fillRect(bx, by, 16, 16);
      ctx.strokeStyle = t.hot ? DRAW.RED : DRAW.BLACK;
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 1, by + 1, 14, 14);
      if (t.hot) {
        ctx.fillStyle = DRAW.RED;
        ctx.fillRect(bx + 5, by + 5, 6, 6);
      }
    }

    const maxTextW = t.hot && !t.done ? 140 : 158;
    const fontPx = rowH >= 33 ? 15 : 14;
    ctx.font = `800 ${fontPx}px -apple-system, "Segoe UI", Arial, sans-serif`;
    ctx.fillStyle = DRAW.BLACK;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const disp = truncateText(ctx, t.text, maxTextW);
    ctx.fillText(disp, 32, yMid + 1);

    if (t.done) {
      const w = ctx.measureText(disp).width;
      ctx.fillStyle = DRAW.RED;
      ctx.fillRect(31, yMid, w + 3, 2);
    } else if (t.hot) {
      ctx.fillStyle = DRAW.RED;
      ctx.fillRect(176, yMid - 8, 16, 16);
      ctx.fillStyle = DRAW.WHITE;
      ctx.font = `900 12px -apple-system, "Segoe UI", Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("!", 184, yMid + 1);
    }

    if (idx < tasks.length - 1 && !t.hot) {
      ctx.fillStyle = DRAW.BLACK;
      for (let dx = 10; dx < 190; dx += 4) ctx.fillRect(dx, yTop + rowH - 1, 2, 1);
    }
  });

  if (footer) {
    ctx.fillStyle = DRAW.BLACK;
    ctx.fillRect(0, 178, 200, 22);
    ctx.fillStyle = DRAW.YELLOW;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitText(ctx, footer, 188, 11, 9, "800");
    ctx.fillText(footer, 100, 189);
  }
}
