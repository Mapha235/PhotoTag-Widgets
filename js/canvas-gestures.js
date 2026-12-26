/**
 * Multi-touch pinch-to-zoom, element selection, drag-to-reposition,
 * and scroll-wheel zoom on #previewCanvas.
 */

export function initCanvasGestures(previewCanvas, state, onRender) {
  const activePointers = new Map();
  let dragMode = null; // "single" | "pinch"
  let dragTarget = "photo";
  let dragStartX = 0;
  let dragStartY = 0;
  let dragStartValX = 0;
  let dragStartValY = 0;
  let pinchStartDist = 0;
  let pinchStartScale = 1;

  function clientToCanvas(clientX, clientY) {
    const rect = previewCanvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / (rect.width || 200)) * 200,
      y: ((clientY - rect.top) / (rect.height || 200)) * 200
    };
  }

  function hitTestElement(cx, cy) {
    const b = state.lastTextBox;
    if (b && cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h) {
      return "text";
    }
    return "photo";
  }

  function getPinchDistance() {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  }

  previewCanvas.addEventListener("pointerdown", (e) => {
    if (!previewCanvas.classList.contains("draggable")) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { previewCanvas.setPointerCapture(e.pointerId); } catch (_) {}

    if (activePointers.size === 1) {
      const pt = clientToCanvas(e.clientX, e.clientY);
      const hit = hitTestElement(pt.x, pt.y);
      document.getElementById("imgSelectedEl").value = hit;
      dragTarget = hit;
      dragMode = "single";
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      if (hit === "text") {
        dragStartValX = state.imgTextX;
        dragStartValY = state.imgTextY;
      } else {
        dragStartValX = state.imgOffsetX;
        dragStartValY = state.imgOffsetY;
      }
      onRender();
    } else if (activePointers.size === 2) {
      dragMode = "pinch";
      const sel = document.getElementById("imgSelectedEl").value;
      dragTarget = sel === "text" && state.lastTextBox ? "text" : "photo";
      pinchStartDist = getPinchDistance() || 1;
      pinchStartScale = dragTarget === "text"
        ? (parseFloat(document.getElementById("imgTextSize").value) || 16)
        : (parseFloat(document.getElementById("imgZoom").value) || 1);
    }
  });

  previewCanvas.addEventListener("pointermove", (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (dragMode === "pinch" && activePointers.size >= 2) {
      const dist = getPinchDistance();
      const ratio = dist / (pinchStartDist || 1);
      if (dragTarget === "text") {
        const nextSize = Math.max(10, Math.min(42, Math.round(pinchStartScale * ratio)));
        document.getElementById("imgTextSize").value = String(nextSize);
      } else {
        const nextZoom = Math.max(0.5, Math.min(3, pinchStartScale * ratio));
        document.getElementById("imgZoom").value = nextZoom.toFixed(2);
      }
      onRender();
    } else if (dragMode === "single" && activePointers.size === 1) {
      const rect = previewCanvas.getBoundingClientRect();
      const dx = ((e.clientX - dragStartX) / (rect.width || 200)) * 200;
      const dy = ((e.clientY - dragStartY) / (rect.height || 200)) * 200;
      if (dragTarget === "text") {
        state.imgTextX = Math.max(8, Math.min(192, dragStartValX + dx));
        state.imgTextY = Math.max(8, Math.min(192, dragStartValY + dy));
        document.getElementById("imgTextPos").value = "custom";
      } else {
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
      dragMode = "single";
      dragStartX = rem.x;
      dragStartY = rem.y;
      if (dragTarget === "text") {
        dragStartValX = state.imgTextX;
        dragStartValY = state.imgTextY;
      } else {
        dragStartValX = state.imgOffsetX;
        dragStartValY = state.imgOffsetY;
      }
    }
  }

  previewCanvas.addEventListener("pointerup", endPhotoPointer);
  previewCanvas.addEventListener("pointercancel", endPhotoPointer);

  previewCanvas.addEventListener("wheel", (e) => {
    if (!previewCanvas.classList.contains("draggable")) return;
    e.preventDefault();
    const sel = document.getElementById("imgSelectedEl").value;
    if (sel === "text" && state.lastTextBox) {
      const sizeEl = document.getElementById("imgTextSize");
      const cur = parseInt(sizeEl.value, 10) || 16;
      sizeEl.value = String(Math.max(10, Math.min(42, cur + (e.deltaY < 0 ? 1 : -1))));
    } else {
      const zoomEl = document.getElementById("imgZoom");
      const cur = parseFloat(zoomEl.value) || 1;
      const next = Math.max(0.5, Math.min(3, cur + (e.deltaY < 0 ? 0.1 : -0.1)));
      zoomEl.value = next.toFixed(2);
    }
    onRender();
  }, { passive: false });
}
