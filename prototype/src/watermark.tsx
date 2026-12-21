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
const CENTER_OPACITY = 0.11;
const WIDTH_RATIO = 0.7;
const MIN_FONT_SIZE = 16;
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

/** Excalidraw's export style for each Notes style. */
export const EXCALIDRAW_STYLE: Record<WatermarkStyle, "shapes" | "center"> = { single: "shapes", board: "center" };

const STYLE_OPTIONS: { value: WatermarkStyle; label: string; hint: string }[] = [
  { value: "single", label: "Single", hint: "A mark on each shape" },
  { value: "board", label: "Board", hint: "One mark sized to the whole drawing" },
];

/** Drop-down arrow next to the LED that picks the watermark style. */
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
      {isOn && <WatermarkStyleMenu value={style} onChange={onStyleChange} />}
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
