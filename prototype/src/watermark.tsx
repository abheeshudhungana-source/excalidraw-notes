import React from "react";
import "./watermark.css";

// The retro LED watermark from the team's Excalidraw work (branch center-led-toggle),
// brought into Excalidraw Notes. The switch turns the Excalidraw watermark on or off,
// both on the board and in exported or copied images (the same setting as the
// export dialog's credit switch).

export const WATERMARK_HOVER_TEXT = "Help us stay free";
export const WATERMARK_LINK_URL = "https://excalidraw.com/";
export const WATERMARK_TEXT = "Excalidraw";

// Same strength the export uses for the Center watermark at "medium" (team build).
export const WATERMARK_INTENSITY = "medium";
const CENTER_OPACITY = 0.11;
const WIDTH_RATIO = 0.7;
const MIN_FONT_SIZE = 16;
const FONT = "Excalifont, Xiaolai, Segoe UI Emoji, sans-serif";
const COLORS = { light: "#6965db", dark: "#a8a5ff" };

export function WatermarkLedToggle({ isOn, onToggle }: { isOn: boolean; onToggle: () => void }) {
  return (
    <div className="xn-led-panel">
      <span className="xn-led-tipwrap">
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-label={`Excalidraw watermark ${isOn ? "on" : "off"}. ${WATERMARK_HOVER_TEXT}`}
        aria-describedby="xn-led-tip"
        data-testid="watermark-led-toggle"
        className={`xn-led-toggle ${isOn ? "xn-led-toggle--on" : "xn-led-toggle--off"}`}
        onClick={onToggle}
      >
        <span className="xn-led-toggle__led" aria-hidden="true" />
        <span className="xn-led-toggle__label">WATERMARK</span>
        <span className="xn-led-toggle__state" aria-hidden="true">{isOn ? "ON" : "OFF"}</span>
      </button>
      {/* Shown on hover and keyboard focus; the browser's own title tooltip is slow and
          doesn't always appear in a side panel. */}
      <span id="xn-led-tip" role="tooltip" className="xn-led-tip" data-testid="watermark-led-tip">{WATERMARK_HOVER_TEXT}</span>
      </span>
      {isOn && (
        <a className="xn-led-link" data-testid="watermark-led-link" href={WATERMARK_LINK_URL}
          target="_blank" rel="noopener noreferrer" aria-label="Open excalidraw.com in a new tab">
          <span aria-hidden="true">↗</span> excalidraw.com
        </a>
      )}
    </div>
  );
}

export type BoardView = {
  scrollX: number;
  scrollY: number;
  zoom: number;
  theme: string;
  // [minX, minY, maxX, maxY] of the drawing, in scene coordinates; null when empty
  bounds: [number, number, number, number] | null;
};

let measureCtx: CanvasRenderingContext2D | null = null;
const textWidthAt100 = () => {
  measureCtx = measureCtx || document.createElement("canvas").getContext("2d");
  if (!measureCtx) return 100 * WATERMARK_TEXT.length * 0.5;
  measureCtx.font = `100px ${FONT}`;
  return measureCtx.measureText(WATERMARK_TEXT).width || 100 * WATERMARK_TEXT.length * 0.5;
};

/** Same sizing as the export's Center watermark: about 70% of the drawing's width. */
export function centerWatermarkLayout(bounds: [number, number, number, number]) {
  const [minX, minY, maxX, maxY] = bounds;
  const contentWidth = Math.max(1, maxX - minX);
  const contentHeight = Math.max(1, maxY - minY);
  const fontSize = Math.max(MIN_FONT_SIZE, Math.round(Math.min(
    (100 * contentWidth * WIDTH_RATIO) / textWidthAt100(),
    contentHeight * 0.6,
  )));
  return { x: minX + contentWidth / 2, baseline: minY + contentHeight / 2 + fontSize * 0.35, fontSize };
}

/** Shows the watermark on the board where the export will put it; clicks pass through. */
export function BoardWatermark({ view }: { view: BoardView | null }) {
  if (!view || !view.bounds) return null;
  const { x, baseline, fontSize } = centerWatermarkLayout(view.bounds);
  const size = fontSize * view.zoom;
  return (
    <div className="xn-board-watermark" data-testid="board-watermark" aria-hidden="true" style={{
      left: (x + view.scrollX) * view.zoom,
      top: (baseline - fontSize + view.scrollY) * view.zoom,
      fontSize: size,
      lineHeight: `${size}px`,
      fontFamily: FONT,
      color: view.theme === "dark" ? COLORS.dark : COLORS.light,
      opacity: CENTER_OPACITY,
    }}>{WATERMARK_TEXT}</div>
  );
}
