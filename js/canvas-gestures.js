/**
 * Multi-touch pinch-to-zoom, corner-handle resize, element selection,
 * drag-to-reposition, and scroll-wheel zoom on #previewCanvas.
 */

const TEXT_MIN = 10;
const TEXT_MAX = 64;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;
const ROTATE_CURSOR = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='%23ffffff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M21 12a9 9 0 1 1-3-6.7L21 8' stroke='%23000000' stroke-width='4'/%3E%3Cpath d='M21 3v5h-5' stroke='%23000000' stroke-width='4'/%3E%3Cpath d='M21 12a9 9 0 1 1-3-6.7L21 8'/%3E%3Cpath d='M21 3v5h-5'/%3E%3C/svg%3E") 10 10, grab`;

export function initCanvasGestures(previewCanvas, state, onRender) {
  const activePointers = new Map();
  let dragMode = null; // "single" | "pinch" | "resize" | "rotate"
  let dragTarget = "none";
  let dragStartX = 0;
  let dragStartY = 0;
  let dragStartValX = 0;
  let dragStartValY = 0;
  let scaleStartDist = 1;
  let scaleStartValue = 1;
  let pinchStartAngle = 0;
  let pinchStartRotDeg = 0;

  function clientToCanvas(clientX, clientY) {
    const rect = previewCanvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / (rect.width || 200)) * 200,
      y: ((clientY - rect.top) / (rect.height || 200)) * 200
    };
  }

  function toLocalCoords(px, py, box) {
    const dx = px - box.cx;
    const dy = py - box.cy;
    const cos = Math.cos(-(box.rotRad || 0));
    const sin = Math.sin(-(box.rotRad || 0));
    return {
      x: dx * cos - dy * sin,
      y: dx * sin + dy * cos
    };
  }

  function hitTestBox(px, py, box) {
    if (!box) return false;
    const loc = toLocalCoords(px, py, box);
    return Math.abs(loc.x) <= box.w / 2 && Math.abs(loc.y) <= box.h / 2;
  }

  function hitTestCornerHandle(px, py, box, radius = 10) {
    if (!box) return false;
    const loc = toLocalCoords(px, py, box);
    const hw = box.w / 2;
    const hh = box.h / 2;
    const corners = [[-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]];
    return corners.some(([cx, cy]) => Math.hypot(loc.x - cx, loc.y - cy) <= radius);
  }

  function hitTestEdgeRotate(px, py, box, margin = 12) {
    if (!box) return false;
    if (hitTestCornerHandle(px, py, box, 10)) return false;
    const loc = toLocalCoords(px, py, box);
    const hw = box.w / 2;
    const hh = box.h / 2;
    const isInside = Math.abs(loc.x) <= hw && Math.abs(loc.y) <= hh;
    const distToEdge = isInside
      ? Math.min(hw - Math.abs(loc.x), hh - Math.abs(loc.y))
      : Math.hypot(Math.max(Math.abs(loc.x) - hw, 0), Math.max(Math.abs(loc.y) - hh, 0));
    return distToEdge <= margin;
  }

  function getSelectedBox(sel) {
    if (sel === "text") return state.lastTextBox;
    if (sel === "photo") return state.lastPhotoBox;
    return null;
  }

  function hitTestElement(cx, cy) {
    if (hitTestBox(cx, cy, state.lastTextBox)) return "text";
    if (hitTestBox(cx, cy, state.lastPhotoBox)) return "photo";
    return "none";
  }

  function getPinchDistance() {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  }

  function getPinchAngle() {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) return 0;
    return Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
  }

  function wrapDeg180(deg) {
    let d = Math.round(deg);
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    return d;
  }

  function getRotEl(target) {
    return document.getElementById(target === "text" ? "imgTextRot" : "imgRot");
  }

  function getScaleValue(target) {
    if (target === "text") return parseFloat(document.getElementById("imgTextSize").value) || 16;
    return parseFloat(document.getElementById("imgZoom").value) || 1;
  }

  function applyScaleRatio(target, baseValue, ratio) {
    if (target === "text") {
      const nextSize = Math.max(TEXT_MIN, Math.min(TEXT_MAX, Math.round(baseValue * ratio)));
      document.getElementById("imgTextSize").value = String(nextSize);
    } else if (target === "photo") {
      const nextZoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, baseValue * ratio));
      document.getElementById("imgZoom").value = nextZoom.toFixed(2);
    }
  }

  previewCanvas.addEventListener("pointerdown", (e) => {
    if (!previewCanvas.classList.contains("draggable")) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { previewCanvas.setPointerCapture(e.pointerId); } catch (_) {}

    if (activePointers.size === 1) {
      const pt = clientToCanvas(e.clientX, e.clientY);
      const currentSel = document.getElementById("imgSelectedEl").value;
      const currentBox = getSelectedBox(currentSel);

      // Resize handle drag on the currently selected element's corners
      if (currentBox && hitTestCornerHandle(pt.x, pt.y, currentBox, 10)) {
        dragTarget = currentSel;
        dragMode = "resize";
        scaleStartDist = Math.hypot(pt.x - currentBox.cx, pt.y - currentBox.cy) || 1;
        scaleStartValue = getScaleValue(currentSel);
        return;
      }

      // Rotate drag when grabbing near any edge of the currently selected element
      if (currentBox && hitTestEdgeRotate(pt.x, pt.y, currentBox)) {
        dragTarget = currentSel;
        dragMode = "rotate";
        pinchStartAngle = Math.atan2(pt.y - currentBox.cy, pt.x - currentBox.cx);
        pinchStartRotDeg = parseFloat(getRotEl(currentSel)?.value) || 0;
        return;
      }

      // Otherwise hit-test to select element and start dragging
      const hit = hitTestElement(pt.x, pt.y);
      document.getElementById("imgSelectedEl").value = hit;
      dragTarget = hit;
      dragMode = hit === "none" ? null : "single";
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      if (hit === "text") {
        dragStartValX = state.imgTextX;
        dragStartValY = state.imgTextY;
      } else if (hit === "photo") {
        dragStartValX = state.imgOffsetX;
        dragStartValY = state.imgOffsetY;
      }
      onRender();
    } else if (activePointers.size === 2) {
      // Pinch-to-zoom ONLY works for the currently selected (highlighted) element
      const sel = document.getElementById("imgSelectedEl").value;
      const box = getSelectedBox(sel);
      if (!box) {
        dragMode = null;
        dragTarget = "none";
        return;
      }
      dragMode = "pinch";
      dragTarget = sel;
      scaleStartDist = getPinchDistance() || 1;
      scaleStartValue = getScaleValue(sel);
      pinchStartAngle = getPinchAngle();
      pinchStartRotDeg = parseFloat(getRotEl(sel)?.value) || 0;
    }
  });

  previewCanvas.addEventListener("pointermove", (e) => {
    if (!previewCanvas.classList.contains("draggable")) return;

    // Hover cursor feedback on desktop when not actively dragging
    if (!activePointers.has(e.pointerId)) {
      const pt = clientToCanvas(e.clientX, e.clientY);
      const sel = document.getElementById("imgSelectedEl").value;
      const box = getSelectedBox(sel);
      if (box && hitTestCornerHandle(pt.x, pt.y, box, 10)) {
        previewCanvas.style.cursor = "nwse-resize";
      } else if (box && hitTestEdgeRotate(pt.x, pt.y, box)) {
        previewCanvas.style.cursor = ROTATE_CURSOR;
      } else {
        previewCanvas.style.cursor = "";
      }
      return;
    }

    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (dragMode === "pinch" && activePointers.size >= 2) {
      const dist = getPinchDistance();
      applyScaleRatio(dragTarget, scaleStartValue, dist / (scaleStartDist || 1));
      const rotEl = getRotEl(dragTarget);
      if (rotEl) {
        const deltaDeg = ((getPinchAngle() - pinchStartAngle) * 180) / Math.PI;
        rotEl.value = String(wrapDeg180(pinchStartRotDeg + deltaDeg));
      }
      onRender();
    } else if (dragMode === "rotate" && activePointers.size === 1) {
      const pt = clientToCanvas(e.clientX, e.clientY);
      const box = getSelectedBox(dragTarget);
      const rotEl = getRotEl(dragTarget);
      if (box && rotEl) {
        const curAngle = Math.atan2(pt.y - box.cy, pt.x - box.cx);
        const deltaDeg = ((curAngle - pinchStartAngle) * 180) / Math.PI;
        rotEl.value = String(wrapDeg180(pinchStartRotDeg + deltaDeg));
        onRender();
      }
    } else if (dragMode === "resize" && activePointers.size === 1) {
      const pt = clientToCanvas(e.clientX, e.clientY);
      const box = getSelectedBox(dragTarget);
      if (box) {
        const curDist = Math.hypot(pt.x - box.cx, pt.y - box.cy);
        applyScaleRatio(dragTarget, scaleStartValue, curDist / (scaleStartDist || 1));
        onRender();
      }
    } else if (dragMode === "single" && activePointers.size === 1) {
      const rect = previewCanvas.getBoundingClientRect();
      const dx = ((e.clientX - dragStartX) / (rect.width || 200)) * 200;
      const dy = ((e.clientY - dragStartY) / (rect.height || 200)) * 200;
      if (dragTarget === "text") {
        state.imgTextX = Math.max(8, Math.min(192, dragStartValX + dx));
        state.imgTextY = Math.max(8, Math.min(192, dragStartValY + dy));
        document.getElementById("imgTextPos").value = "custom";
      } else if (dragTarget === "photo") {
        state.imgOffsetX = dragStartValX + dx;
        state.imgOffsetY = dragStartValY + dy;
      }
      onRender();
    }
  });

  function endPhotoPointer(e) {
    activePointers.delete(e.pointerId);
    try { previewCanvas.releasePointerCapture(e.pointerId); } catch (_) {}
    if (activePointers.size === 0) {
      dragMode = null;
    } else if (activePointers.size === 1) {
      const rem = Array.from(activePointers.values())[0];
      if (dragTarget === "text" || dragTarget === "photo") {
        dragMode = "single";
        dragStartX = rem.x;
        dragStartY = rem.y;
        dragStartValX = dragTarget === "text" ? state.imgTextX : state.imgOffsetX;
        dragStartValY = dragTarget === "text" ? state.imgTextY : state.imgOffsetY;
      } else {
        dragMode = null;
      }
    }
  }

  previewCanvas.addEventListener("pointerup", endPhotoPointer);
  previewCanvas.addEventListener("pointercancel", endPhotoPointer);

  previewCanvas.addEventListener("wheel", (e) => {
    if (!previewCanvas.classList.contains("draggable")) return;
    const sel = document.getElementById("imgSelectedEl").value;
    if (!getSelectedBox(sel)) return;
    e.preventDefault();
    if (sel === "text") {
      const sizeEl = document.getElementById("imgTextSize");
      const cur = parseInt(sizeEl.value, 10) || 16;
      sizeEl.value = String(Math.max(TEXT_MIN, Math.min(TEXT_MAX, cur + (e.deltaY < 0 ? 1 : -1))));
    } else if (sel === "photo") {
      const zoomEl = document.getElementById("imgZoom");
      const cur = parseFloat(zoomEl.value) || 1;
      const next = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cur + (e.deltaY < 0 ? 0.1 : -0.1)));
      zoomEl.value = next.toFixed(2);
    }
    onRender();
  }, { passive: false });
}
