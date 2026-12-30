export function getCanvasPoint(event, rect, canvasWidth, canvasHeight) {
  if (
    !Number.isFinite(event?.clientX) ||
    !Number.isFinite(event?.clientY) ||
    !Number.isFinite(rect?.left) ||
    !Number.isFinite(rect?.top) ||
    !Number.isFinite(rect?.width) ||
    !Number.isFinite(rect?.height) ||
    rect.width <= 0 ||
    rect.height <= 0 ||
    !Number.isFinite(canvasWidth) ||
    !Number.isFinite(canvasHeight) ||
    canvasWidth <= 0 ||
    canvasHeight <= 0
  ) return null;

  return {
    x: (event.clientX - rect.left) * (canvasWidth / rect.width),
    y: (event.clientY - rect.top) * (canvasHeight / rect.height),
  };
}

export function isWithinHitRadius(point, target, radius) {
  return Math.hypot(point.x - target.x, point.y - target.y) < radius;
}
