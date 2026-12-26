/**
 * Shared Canvas Text Helpers & Widget Router
 */
import { renderTasksWidget } from "./tasks.js";
import { renderStatusWidget } from "./status.js";
import { renderQRWidget } from "./qr-ice.js";
import { renderCalibrationOrImage } from "./photo.js";

export function fitText(ctx, text, maxWidth, startPx, minPx, weight = "800") {
  let px = startPx;
  while (px > minPx) {
    ctx.font = `${weight} ${px}px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) break;
    px -= 1;
  }
  return px;
}

export function truncateText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + "…").width > maxWidth) {
    s = s.slice(0, -1);
  }
  return s + "…";
}

export function renderActiveWidget(ctx, state) {
  if (state.activeTemplate === "tasks") {
    renderTasksWidget(ctx);
    return false;
  }
  if (state.activeTemplate === "status") {
    renderStatusWidget(ctx);
    return false;
  }
  if (state.activeTemplate === "qr") {
    renderQRWidget(ctx, state.iceDisplayMode);
    return false;
  }
  return renderCalibrationOrImage(ctx, state);
}
