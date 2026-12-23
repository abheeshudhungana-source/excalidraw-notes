import React from "react";
import "./watermark.css";

// The retro LED watermark from the team's Excalidraw work (branch center-led-toggle),
// brought into Excalidraw Notes. The switch turns the Excalidraw watermark on or off,
// both on the board and in exported or copied images (the same setting as the
// export dialog's credit switch).

export const WATERMARK_HOVER_TEXT = "Help us stay free";
export const WATERMARK_TEXT = "MADE WITH EXCALIDRAW";

// Same strength the export uses for the Center watermark at "medium" (team build).
export const WATERMARK_INTENSITY = "medium";
const FONT = "Excalifont, Xiaolai, Segoe UI Emoji, sans-serif";
const COLORS = { light: "#6965db", dark: "#a8a5ff" };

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
 * WATERMARK turns the Excalidraw watermark on or off (board and exports). The
 * excalidraw.com link has its own LED switch, LINK, in Excalidraw's Export image dialog
 * (team build), next to the other export settings.
 */
export type WatermarkStyle = "single" | "board";

/**
 * Excalidraw's export style for each Notes style. The client chose one mark in
 * the bottom-right corner (Dec 23), so both map to Excalidraw's corner style and
 * the style menu is no longer shown.
 */
export const EXCALIDRAW_STYLE: Record<WatermarkStyle, "corner"> = { single: "corner", board: "corner" };

const STYLE_OPTIONS: { value: WatermarkStyle; label: string; hint: string }[] = [
  { value: "single", label: "Single", hint: "A mark on each shape" },
  { value: "board", label: "Board", hint: "One mark sized to the whole drawing" },
];

const SHOW_STYLE_MENU = false;

/** Drop-down arrow next to the LED that picks the watermark style (hidden while there is one style). */
function WatermarkStyleMenu({ value, onChange }: { value: WatermarkStyle; onChange: (v: WatermarkStyle) => void }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close, true);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close, true); document.removeEventListener("keydown", esc); };
  }, [open]);
  const current = STYLE_OPTIONS.find((o) => o.value === value) ?? STYLE_OPTIONS[0];
  return (
    <span className="xn-style-wrap" ref={ref}>
      <button type="button" className="xn-led-toggle xn-style-button" data-testid="watermark-style-button"
        aria-haspopup="menu" aria-expanded={open} aria-label={`Watermark style: ${current.label}. Choose style`}
        onClick={() => setOpen((v) => !v)}>
        <span className="xn-led-toggle__state xn-style-button__value">{current.label.toUpperCase()}</span>
        <span className="xn-style-button__arrow" aria-hidden="true">▾</span>
      </button>
      {open && (
        <span role="menu" className="xn-style-menu" data-testid="watermark-style-menu">
          {STYLE_OPTIONS.map((o) => (
            <button key={o.value} type="button" role="menuitemradio" aria-checked={o.value === value}
              data-testid={`watermark-style-${o.value}`}
              className={`xn-style-menu__item ${o.value === value ? "xn-style-menu__item--on" : ""}`}
              onClick={() => { onChange(o.value); setOpen(false); }}>
              <span className="xn-style-menu__check" aria-hidden="true">{o.value === value ? "●" : "○"}</span>
              <span className="xn-style-menu__text"><b>{o.label}</b><small>{o.hint}</small></span>
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

export function WatermarkLedToggle({ isOn, onToggle, style, onStyleChange }: {
  isOn: boolean; onToggle: () => void; style: WatermarkStyle; onStyleChange: (v: WatermarkStyle) => void;
}) {
  return (
    <div className="xn-led-panel">
      {/* one style only now (bottom-right corner), so the style menu is hidden */}
      {SHOW_STYLE_MENU && isOn && <WatermarkStyleMenu value={style} onChange={onStyleChange} />}
      <LedSwitch isOn={isOn} onToggle={onToggle} label="WATERMARK" tip={WATERMARK_HOVER_TEXT}
        ariaLabel="Excalidraw watermark" testId="watermark-led-toggle" tipTestId="watermark-led-tip" />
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
  // bounds of each element, so the corner mark can step below a shape in the corner
  obstacles?: [number, number, number, number][];
};

// Same numbers as Excalidraw's export badge (packages/excalidraw/scene/exportAttribution.ts)
const CORNER_MIN_FONT = 12;
const CORNER_MAX_FONT = 32;
const CORNER_FONT_RATIO = 0.015;
const CORNER_OPACITY = 0.6; // export intensity "medium"
const CORNER_COLORS = { light: "#46464f", dark: "#b8b8c0" };

let measureCtx: CanvasRenderingContext2D | null = null;
const measureAt = (fontSize: number) => {
  measureCtx = measureCtx || document.createElement("canvas").getContext("2d");
  if (!measureCtx) return fontSize * WATERMARK_TEXT.length * 0.5;
  measureCtx.font = `${fontSize}px ${FONT}`;
  return measureCtx.measureText(WATERMARK_TEXT).width || fontSize * WATERMARK_TEXT.length * 0.5;
};

/**
 * Where the export puts "MADE WITH EXCALIDRAW": the bottom-right corner of the
 * drawing, or just below it at the right edge when a shape is in that corner.
 */
export function cornerWatermarkLayout(bounds: [number, number, number, number], obstacles: [number, number, number, number][] = []) {
  const [minX, minY, maxX, maxY] = bounds;
  const fontSize = Math.min(CORNER_MAX_FONT, Math.max(CORNER_MIN_FONT,
    Math.round(Math.max(maxX - minX, maxY - minY) * CORNER_FONT_RATIO)));
  const width = measureAt(fontSize);
  const clearance = Math.round(fontSize * 0.5);
  const x = maxX - width;
  let y = maxY - fontSize;
  const blocked = width > maxX - minX || fontSize > maxY - minY || obstacles.some(([x1, y1, x2, y2]) =>
    x - clearance < x2 && x + width + clearance > x1 && y - clearance < y2 && y + fontSize + clearance > y1);
  if (blocked) y = maxY + Math.round(fontSize * 0.35);
  return { x, y, width, fontSize, below: blocked };
}

/** Shows the watermark on the board where the export will put it; clicks pass through. */
export function BoardWatermark({ view }: { view: BoardView | null }) {
  if (!view || !view.bounds) return null;
  const { x, y, width, fontSize } = cornerWatermarkLayout(view.bounds, view.obstacles);
  const size = fontSize * view.zoom;
  return (
    <div className="xn-board-watermark xn-board-watermark--corner" data-testid="board-watermark" data-style="corner" aria-hidden="true" style={{
      left: (x + view.scrollX) * view.zoom,
      top: (y + view.scrollY) * view.zoom,
      width: width * view.zoom,
      textAlign: "right",
      fontSize: size,
      lineHeight: `${size}px`,
      fontFamily: FONT,
      color: view.theme === "dark" ? CORNER_COLORS.dark : CORNER_COLORS.light,
      opacity: CORNER_OPACITY,
    }}>{WATERMARK_TEXT}</div>
  );
}
