import type { CSSProperties } from "react";
import { palettes } from "@/task-effects/appearance.js";
import { Badge } from "@/components/ui/badge.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import type { SidebarTaskStyle } from "@/store/index.js";
import { useLingStore } from "@/store/StoreProvider.js";

export function useSidebarTaskEffect(active: boolean) {
  return useLingStore((state) =>
    active && state.sidebarTaskEffectEnabled ? state.sidebarTaskStyle : undefined,
  );
}

export function SidebarTaskEffect({
  style,
  waiting,
}: {
  style: SidebarTaskStyle;
  waiting: boolean;
}) {
  const { sidebarPalette, composerPalette, sidebarSpeed } = useLingStore(
    (state) => state.beamAppearance,
  );
  const palette = sidebarPalette === "sync" ? composerPalette : sidebarPalette;
  const colors = waiting
    ? ["#D97706", "#F59E0B", "#FCD34D", "#FCD34D", "#F59E0B", "#D97706"]
    : palettes[palette];
  const vars: Record<string, string> = { "--beam-speed": String(sidebarSpeed / 100) };
  for (let i = 0; i < 6; i++) {
    const pos = (i * (colors.length - 1)) / 5;
    const lower = Math.floor(pos);
    const pct = Math.round((pos - lower) * 100);
    vars["--beam-" + i] = pct
      ? `color-mix(in srgb,${colors[lower]} ${100 - pct}%,${colors[lower + 1]})`
      : colors[lower]!;
  }
  const spots =
    style === "sweep" ? (
      <span className="task-light" />
    ) : (
      <>
        <span className="task-light" />
        <span className="task-light" />
        <span className="task-light" />
      </>
    );
  return (
    <span
      aria-hidden="true"
      data-task-effect={style}
      data-waiting={waiting || undefined}
      data-palette={palette}
      className="pointer-events-none absolute inset-0 rounded-[inherit]"
      style={vars as CSSProperties}
    >
      <span className="task-halo">
        <span>{spots}</span>
      </span>
      <span className="task-rim">
        <span>{spots}</span>
      </span>
    </span>
  );
}

export const waitingBadgeClass = "bg-warning-surface text-warning-surface-foreground text-ui-xs";
export function TaskStatusLabel({ waiting = false }: { waiting?: boolean }) {
  const { intl } = useLingIntl();
  return (
    <Badge
      className={
        waiting ? waitingBadgeClass : "bg-progress-surface text-progress-surface-foreground"
      }
    >
      {intl.formatMessage({ id: waiting ? "taskList.permissionTag" : "monitor.status.running" })}
    </Badge>
  );
}
