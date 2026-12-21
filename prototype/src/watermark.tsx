import React from "react";
import "./watermark.css";

// The retro LED watermark from the team's Excalidraw work (branch center-led-toggle),
// brought into Excalidraw Notes. The switch turns the Excalidraw watermark on or off,
// both on the board and in exported or copied images (the same setting as the
// export dialog's credit switch).

export const WATERMARK_HOVER_TEXT = "Help us stay free";
export const WATERMARK_TEXT = "Excalidraw";

// Same strength the export uses for the Center watermark at "medium" (team build).
export const WATERMARK_INTENSITY = "medium";
const CENTER_OPACITY = 0.11;
const WIDTH_RATIO = 0.7;
const MIN_FONT_SIZE = 16;
const FONT = "Excalifont, Xiaolai, Segoe UI Emoji, sans-serif";
const COLORS = { light: "#6965db", dark: "#a8a5ff" };

export const LINK_HOVER_TEXT = "Link exports to excalidraw.com";

type LedSwitchProps = {
  isOn: boolean;
  onToggle: () => void;
  label: string;
  tip: string;
  ariaLabel: string;
  testId: string;
  tipTestId: string;
};

/** One retro LED switch with its own hover label. */
function LedSwitch({ isOn, onToggle, label, tip, ariaLabel, testId, tipTestId }: LedSwitchProps) {
  return (
    <span className="xn-led-tipwrap">
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-label={`${ariaLabel} ${isOn ? "on" : "off"}. ${tip}`}
        aria-describedby={tipTestId}
        data-testid={testId}
        className={`xn-led-toggle ${isOn ? "xn-led-toggle--on" : "xn-led-toggle--off"}`}
        onClick={onToggle}
      >
        <span className="xn-led-toggle__led" aria-hidden="true" />
        <span className="xn-led-toggle__label">{label}</span>
        <span className="xn-led-toggle__state" aria-hidden="true">{isOn ? "ON" : "OFF"}</span>
      </button>
      {/* Shown only while the pointer is over the switch (or on keyboard focus); the
          browser's own title tooltip is slow and doesn't always appear in a side panel. */}
      <span id={tipTestId} role="tooltip" className="xn-led-tip" data-testid={tipTestId}>{tip}</span>
    </span>
  );
}

/**
 * WATERMARK turns the Excalidraw watermark on or off (board and exports).
 * LINK, shown while the watermark is on, turns the excalidraw.com link in exports on
 * or off: the clickable mark in SVGs, the linked image when pasting into docs and
 * email, and the link in the share caption. Screenshots and PNG files are plain
 * pictures, so they can't carry a clickable link.
 */
export function WatermarkLedToggle({ isOn, onToggle, linkOn, onToggleLink }: {
  isOn: boolean;
  onToggle: () => void;
  linkOn: boolean;
  onToggleLink: () => void;
}) {
  return (
    <div className="xn-led-panel">
      <LedSwitch isOn={isOn} onToggle={onToggle} label="WATERMARK" tip={WATERMARK_HOVER_TEXT}
        ariaLabel="Excalidraw watermark" testId="watermark-led-toggle" tipTestId="watermark-led-tip" />
      {isOn && (
        <LedSwitch isOn={linkOn} onToggle={onToggleLink} label="LINK" tip={LINK_HOVER_TEXT}
          ariaLabel="excalidraw.com link in exports" testId="watermark-link-toggle" tipTestId="watermark-link-tip" />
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
