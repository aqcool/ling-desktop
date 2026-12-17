import { Check, Link2 } from "lucide-react";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { useLingStore } from "@/store/StoreProvider.js";
import { ControlHintTooltip } from "@/ControlHintTooltip.js";
import { palettes, type Palette } from "./appearance.js";
import { ComposerBeam } from "./RunningBeam.js";

export function BeamControls({ target }: { target: "composer" | "sidebar" }) {
  const { intl } = useLingIntl();
  const appearance = useLingStore((s) => s.beamAppearance);
  const save = useLingStore((s) => s.setBeamAppearance);
  const key = target === "composer" ? "composerPalette" : "sidebarPalette";
  const choices: Array<Palette | "sync"> = Object.keys(palettes) as Palette[];
  if (target === "sidebar") choices.unshift("sync");
  function slider(field: "composerSpeed" | "sidebarSpeed" | "thickness") {
    const type = field === "thickness" ? "thickness" : "speed";
    const value = appearance[field];
    return (
      <label className="flex flex-1 items-center gap-3 text-ui-sm text-foreground-subtle">
        {intl.formatMessage({ id: "settings.beam." + type })}
        <input
          data-testid={target + "-" + type}
          className="min-w-16 flex-1 cursor-pointer accent-icon-blue"
          type="range"
          min={25}
          max={200}
          step={5}
          value={value}
          onChange={(event) => save({ ...appearance, [field]: event.currentTarget.valueAsNumber })}
        />
        <span className="w-12 text-right tabular-nums">{(value / 100).toFixed(2)}×</span>
      </label>
    );
  }
  return (
    <div className="space-y-3 py-2">
      {target === "composer" && (
        <div data-testid="composer-beam-preview" className="relative">
          <div className="flex h-12 items-center rounded-2xl border border-input-border bg-input px-4 text-ui-sm text-foreground-subtle">
            {intl.formatMessage({ id: "settings.beam.preview" })}
          </div>
          <ComposerBeam active />
        </div>
      )}
      <div
        className="flex flex-wrap items-center gap-2 text-ui-sm text-foreground-subtle"
        role="group"
        aria-label={intl.formatMessage({ id: "settings.beam.palette" })}
      >
        <span className="mr-1">{intl.formatMessage({ id: "settings.beam.palette" })}</span>
        {choices.map((color) => {
          const label = intl.formatMessage({ id: "settings.beam." + color });
          const checked = appearance[key] === color;
          return (
            <ControlHintTooltip key={color} title={label}>
              <button
                type="button"
                data-testid={target + "-palette-" + color}
                aria-label={label}
                aria-pressed={checked}
                onClick={() => save({ ...appearance, [key]: color })}
                className="grid h-6 w-10 place-items-center rounded-full border border-border aria-pressed:ring-2 aria-pressed:ring-icon-blue aria-pressed:ring-offset-2 aria-pressed:ring-offset-background"
                style={
                  color === "sync"
                    ? undefined
                    : { background: `linear-gradient(110deg,${palettes[color].join(",")})` }
                }
              >
                {color === "sync" ? (
                  <Link2 className="size-3.5" />
                ) : (
                  checked && <Check className="size-3.5 text-white drop-shadow" strokeWidth={3} />
                )}
              </button>
            </ControlHintTooltip>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {slider(target === "composer" ? "composerSpeed" : "sidebarSpeed")}
        {target === "composer" && slider("thickness")}
      </div>
    </div>
  );
}
