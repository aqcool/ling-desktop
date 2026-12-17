import { BeamControls } from "@/task-effects/BeamControls.js";
import SwitchButton from "@/components/kokonutui/switch-button.js";
import type { Theme } from "@/useTheme.js";
import { type ReactNode, useState } from "react";
import { resolveTheme } from "@/useTheme.js";
import { Input } from "@/components/ui/input.js";
import { Switch } from "@/components/ui/switch.js";
import {
  getThemeOptionLabel,
  SettingsGroup,
  SettingsRow,
  ThemePreviewCard,
  ThemeSelect,
} from "@/settings/SettingsPageParts.js";
import { getCodePreviewTheme } from "@/lib/codePreviewPreferences.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { SIDEBAR_TASK_STYLES, type CodePreviewSettings } from "@/store/index.js";
import { useLingStore } from "@/store/StoreProvider.js";
import { SidebarTaskEffect, TaskStatusLabel } from "@/SidebarTaskEffect.js";
import { MAX_UI_FONT_SIZE_PX, MIN_UI_FONT_SIZE_PX } from "@/lib/uiFontSize.js";

function FontSizeInput({
  value,
  min,
  max,
  ariaLabel,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  ariaLabel: string;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));

  const commit = () => {
    const parsed = draft.trim() === "" ? Number.NaN : Number(draft);
    const nextValue = Number.isFinite(parsed)
      ? Math.min(max, Math.max(min, Math.round(parsed)))
      : value;
    setDraft(String(nextValue));
    if (nextValue !== value) {
      onChange(nextValue);
    }
  };

  return (
    <div className="relative w-28">
      <Input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={draft}
        aria-label={ariaLabel}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.currentTarget.blur();
          } else if (event.key === "Escape") {
            event.preventDefault();
            setDraft(String(value));
          }
        }}
        className="rounded-full pr-10 text-ui-caption md:text-ui-caption text-right tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-ui-caption text-foreground-subtle">
        px
      </span>
    </div>
  );
}

function SidebarTaskEffectSetting() {
  const { intl } = useLingIntl();
  const enabled = useLingStore((state) => state.sidebarTaskEffectEnabled);
  const setEnabled = useLingStore((state) => state.setSidebarTaskEffectEnabled);
  const selected = useLingStore((state) => state.sidebarTaskStyle);
  const select = useLingStore((state) => state.setSidebarTaskStyle);
  const label = intl.formatMessage({ id: "settings.sidebarTaskEffect" });
  return (
    <SettingsRow
      searchId="settings.sidebarTaskEffect"
      label={label}
      description={intl.formatMessage({ id: "settings.sidebarTaskEffectDescription" })}
      control={
        <Switch
          aria-label={label}
          data-testid="sidebar-task-effect-switch"
          checked={enabled}
          onCheckedChange={setEnabled}
        />
      }
      detail={
        <>
          <div
            role="group"
            aria-label={label}
            className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-3 pb-2"
          >
            {SIDEBAR_TASK_STYLES.map((style) => {
              const waiting = style === "outer";
              const title = intl.formatMessage({ id: "settings.sidebarTaskEffect." + style });
              return (
                <button
                  key={style}
                  type="button"
                  data-task-effect-option={style}
                  aria-label={title}
                  aria-pressed={selected === style}
                  disabled={!enabled}
                  onClick={() => select(style)}
                  className="relative isolate flex min-h-10 items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-left text-ui-sm hover:bg-hover aria-pressed:border-icon-blue disabled:opacity-50"
                >
                  {enabled && <SidebarTaskEffect style={style} waiting={waiting} />}
                  <span>{title}</span>
                  <TaskStatusLabel waiting={waiting} />
                </button>
              );
            })}
          </div>
          {enabled && <BeamControls target="sidebar" />}
        </>
      }
    />
  );
}

export function AppearanceSectionContent({
  applicationIconSetting,
  codePreviewSettings,
  setCodePreviewSettings,
  theme,
  setTheme,
  uiFontSizePx,
  setUiFontSizePx,
  isMacDesktop,
  composerGlowEnabled,
  setComposerGlowEnabled,
  fontSmoothingEnabled,
  setFontSmoothingEnabled,
}: {
  applicationIconSetting: ReactNode;
  codePreviewSettings: CodePreviewSettings;
  setCodePreviewSettings: (settings: Partial<CodePreviewSettings>) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  isMacDesktop: boolean;
  composerGlowEnabled: boolean;
  setComposerGlowEnabled: (enabled: boolean) => void;
  fontSmoothingEnabled: boolean;
  setFontSmoothingEnabled: (enabled: boolean) => void;
  uiFontSizePx: number;
  setUiFontSizePx: (fontSizePx: number) => void;
}) {
  const { intl } = useLingIntl();
  const taskProgressOrbEnabled = useLingStore((state) => state.taskProgressOrbEnabled);
  const setTaskProgressOrbEnabled = useLingStore((state) => state.setTaskProgressOrbEnabled);
  const activePreviewMode = resolveTheme(theme);

  return (
    <>
      <div className="min-w-0 space-y-4">
        <h3 className="text-ui-base font-medium text-foreground">
          {intl.formatMessage({ id: "settings.appearance.interfaceTitle" })}
        </h3>
        <SettingsGroup>
          <SettingsRow
            searchId="settings.themeMode"
            label={intl.formatMessage({ id: "settings.themeMode" })}
            description={intl.formatMessage({
              id: "settings.themeModeDescription",
            })}
            controlLayout="wide"
            control={
              <SwitchButton
                mode={theme}
                label={intl.formatMessage({ id: "settings.themeMode" })}
                labels={{
                  system: intl.formatMessage({ id: "settings.themeMode.system" }),
                  light: intl.formatMessage({ id: "settings.themeMode.light" }),
                  dark: intl.formatMessage({ id: "settings.themeMode.dark" }),
                }}
                onChange={setTheme}
              />
            }
          />
          {applicationIconSetting}
          <SettingsRow
            searchId="settings.uiFontSize"
            label={intl.formatMessage({ id: "settings.uiFontSize" })}
            description={intl.formatMessage({
              id: "settings.uiFontSizeDescription",
            })}
            control={
              <FontSizeInput
                key={uiFontSizePx}
                min={MIN_UI_FONT_SIZE_PX}
                max={MAX_UI_FONT_SIZE_PX}
                value={uiFontSizePx}
                onChange={setUiFontSizePx}
                ariaLabel={intl.formatMessage({ id: "settings.uiFontSize" })}
              />
            }
          />
          {isMacDesktop ? (
            <SettingsRow
              searchId="settings.fontSmoothing"
              label={intl.formatMessage({ id: "settings.fontSmoothing" })}
              description={intl.formatMessage({ id: "settings.fontSmoothingDescription" })}
              control={
                <Switch
                  data-testid="font-smoothing-switch"
                  aria-label={intl.formatMessage({ id: "settings.fontSmoothing" })}
                  checked={fontSmoothingEnabled}
                  onCheckedChange={setFontSmoothingEnabled}
                />
              }
            />
          ) : null}
          <SidebarTaskEffectSetting />
          <SettingsRow
            detail={composerGlowEnabled && <BeamControls target="composer" />}
            searchId="settings.composerGlow"
            label={intl.formatMessage({ id: "settings.composerGlow" })}
            description={intl.formatMessage({ id: "settings.composerGlowDescription" })}
            control={
              <Switch
                data-testid="composer-glow-switch"
                aria-label={intl.formatMessage({ id: "settings.composerGlow" })}
                checked={composerGlowEnabled}
                onCheckedChange={setComposerGlowEnabled}
              />
            }
          />
          <SettingsRow
            searchId="settings.taskProgressOrb"
            label={intl.formatMessage({ id: "settings.taskProgressOrb" })}
            description={intl.formatMessage({ id: "settings.taskProgressOrbDescription" })}
            control={
              <Switch
                data-testid="task-progress-orb-switch"
                aria-label={intl.formatMessage({ id: "settings.taskProgressOrb" })}
                checked={taskProgressOrbEnabled}
                onCheckedChange={setTaskProgressOrbEnabled}
              />
            }
          />
        </SettingsGroup>
      </div>

      <div className="space-y-6">
        <div className="min-w-0 space-y-3">
          <div>
            <h3 className="text-ui-base font-medium text-foreground">
              {intl.formatMessage({ id: "settings.appearance.codeTitle" })}
            </h3>
            <p className="mt-1 text-ui-caption text-foreground-subtle">
              {intl.formatMessage({
                id: "settings.appearance.codeDescription",
              })}
            </p>
          </div>
          <SettingsGroup>
            <SettingsRow
              searchId="settings.lightTheme"
              label={intl.formatMessage({ id: "settings.lightTheme" })}
              description={intl.formatMessage({
                id: "settings.lightThemeDescription",
              })}
              control={
                <ThemeSelect
                  value={codePreviewSettings.lightTheme}
                  onValueChange={(value) => setCodePreviewSettings({ lightTheme: value })}
                />
              }
            />
            <SettingsRow
              searchId="settings.darkTheme"
              label={intl.formatMessage({ id: "settings.darkTheme" })}
              description={intl.formatMessage({
                id: "settings.darkThemeDescription",
              })}
              control={
                <ThemeSelect
                  value={codePreviewSettings.darkTheme}
                  onValueChange={(value) => setCodePreviewSettings({ darkTheme: value })}
                />
              }
            />
            <SettingsRow
              searchId="settings.showLineNumbers"
              label={intl.formatMessage({ id: "settings.showLineNumbers" })}
              description={intl.formatMessage({
                id: "settings.showLineNumbersDescription",
              })}
              control={
                <Switch
                  checked={codePreviewSettings.showLineNumbers}
                  onCheckedChange={(checked) =>
                    setCodePreviewSettings({ showLineNumbers: checked })
                  }
                />
              }
            />
            <SettingsRow
              searchId="settings.wrapLongLines"
              label={intl.formatMessage({ id: "settings.wrapLongLines" })}
              description={intl.formatMessage({
                id: "settings.wrapLongLinesDescription",
              })}
              control={
                <Switch
                  checked={codePreviewSettings.wrapLongLines}
                  onCheckedChange={(checked) => setCodePreviewSettings({ wrapLongLines: checked })}
                />
              }
            />
            <SettingsRow
              searchId="settings.fontSize"
              label={intl.formatMessage({ id: "settings.fontSize" })}
              description={intl.formatMessage({
                id: "settings.fontSizeDescription",
              })}
              control={
                <FontSizeInput
                  key={codePreviewSettings.fontSizePx}
                  min={12}
                  max={20}
                  value={codePreviewSettings.fontSizePx}
                  onChange={(fontSizePx) => setCodePreviewSettings({ fontSizePx })}
                  ariaLabel={intl.formatMessage({ id: "settings.fontSize" })}
                />
              }
            />
          </SettingsGroup>
        </div>

        <div className="min-w-0 space-y-4">
          <div>
            <h3 className="text-ui-base font-medium text-foreground">
              {intl.formatMessage({ id: "settings.previewSectionTitle" })}
            </h3>
            <p className="mt-1 text-ui-caption text-foreground-subtle">
              {intl.formatMessage({ id: "settings.previewDescription" })}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <ThemePreviewCard
              mode="light"
              title={intl.formatMessage({ id: "settings.previewLight" })}
              themeName={getThemeOptionLabel(codePreviewSettings.lightTheme)}
              theme={getCodePreviewTheme("light", codePreviewSettings)}
              isActive={activePreviewMode === "light"}
              showLineNumbers={codePreviewSettings.showLineNumbers}
              wrapLongLines={codePreviewSettings.wrapLongLines}
              fontSizePx={codePreviewSettings.fontSizePx}
            />
            <ThemePreviewCard
              mode="dark"
              title={intl.formatMessage({ id: "settings.previewDark" })}
              themeName={getThemeOptionLabel(codePreviewSettings.darkTheme)}
              theme={getCodePreviewTheme("dark", codePreviewSettings)}
              isActive={activePreviewMode === "dark"}
              showLineNumbers={codePreviewSettings.showLineNumbers}
              wrapLongLines={codePreviewSettings.wrapLongLines}
              fontSizePx={codePreviewSettings.fontSizePx}
            />
          </div>
        </div>
      </div>
    </>
  );
}
