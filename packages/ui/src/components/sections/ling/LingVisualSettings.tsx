import React from 'react';
import { ActivityVisualSettings } from './ActivityVisualSettings';
import { ThemeAppearancePicker } from './ThemeAppearancePicker';
import { WindowAppearanceSettings, WindowControls } from './WindowAppearanceSettings';
import { canSetAppIcon } from '@/lib/desktopRuntime';
import { canSetWindowTransparency } from '@/lib/windowTransparency';

import { DEFAULT_EDITOR_FONT_SIZE, useUIStore } from '@/stores/useUIStore';
import { useSessionDisplayStore } from '@/stores/useSessionDisplayStore';
import { Button } from '@/components/ui/button';
import { NumberInput } from '@/components/ui/number-input';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Icon } from "@/components/icon/Icon";
import {
    isDesktopShell,
    isVSCodeRuntime,
    isWebRuntime,
    usesFramelessElectronChrome,
} from '@/lib/desktop';
import { useDeviceInfo } from '@/lib/device';
import { usePwaDetection } from '@/hooks/usePwaDetection';
import { loadDesktopSettings, updateDesktopSettings } from '@/lib/persistence';
import { saveAppearanceLocale } from '@/lib/settings/appearanceLocale';
import { CODE_FONT_OPTIONS, CUSTOM_FONT_ID, DEFAULT_MONO_FONT, DEFAULT_UI_FONT, fontOptionLabel, UI_FONT_OPTIONS, UI_FONT_WEIGHT_OPTIONS, type MonoFontOption, type UiFontOption, type UiFontWeight } from '@/lib/fontOptions';
import { useI18n, type I18nKey } from '@/lib/i18n';
import { useEnterpriseMode } from '@/stores/useEnterprisePolicyStore';
import { useFontPreferences } from '@/hooks/useFontPreferences';
import { SpacingAndLineHeightFields } from './ChatLineHeightSetting';
import { normalizeMobileKeyboardMode, supportsMobileKeyboardResizeContent, type MobileKeyboardMode } from '@/lib/mobileKeyboardMode';
import {
    SettingsSection,
    SettingsFieldRow,
    SettingsCheckboxRow,
    SettingsChipGroup,
    SETTINGS_SELECT_TRIGGER_CLASS,
    SETTINGS_RESET_BUTTON_CLASS,
    SETTINGS_CONTROL_CLUSTER_CLASS,
    SETTINGS_NUMBER_STEPPER_ROW_CLASS,
    SETTINGS_NUMBER_UNIT_CLASS,
    SETTINGS_FIELDS_STACK_CLASS,
    SETTINGS_OPTION_STACK_CLASS,
    SETTINGS_HELPER_CLASS,
} from '@/components/sections/shared/SettingsSection';

interface Option<T extends string> {
    id: T;
    labelKey: I18nKey;
    descriptionKey?: I18nKey;
}

const DEFAULT_PWA_INSTALL_NAME = 'ling - AI Coding Assistant';
const PWA_ORIENTATION_OPTIONS: Option<'system' | 'portrait' | 'landscape'>[] = [
    {
        id: 'system',
        labelKey: 'settings.ling.visual.option.pwaOrientation.system.label',
        descriptionKey: 'settings.ling.visual.option.pwaOrientation.system.description',
    },
    {
        id: 'portrait',
        labelKey: 'settings.ling.visual.option.pwaOrientation.portrait.label',
        descriptionKey: 'settings.ling.visual.option.pwaOrientation.portrait.description',
    },
    {
        id: 'landscape',
        labelKey: 'settings.ling.visual.option.pwaOrientation.landscape.label',
        descriptionKey: 'settings.ling.visual.option.pwaOrientation.landscape.description',
    },
];

const MOBILE_KEYBOARD_MODE_OPTIONS: Option<MobileKeyboardMode>[] = [
    {
        id: 'native',
        labelKey: 'settings.ling.visual.option.mobileKeyboardMode.native.label',
        descriptionKey: 'settings.ling.visual.option.mobileKeyboardMode.native.description',
    },
    {
        id: 'resize-content',
        labelKey: 'settings.ling.visual.option.mobileKeyboardMode.resizeContent.label',
        descriptionKey: 'settings.ling.visual.option.mobileKeyboardMode.resizeContent.description',
    },
];

type PwaInstallNameWindow = Window & {
    __LING_SET_PWA_INSTALL_NAME__?: (value: string) => string;
    __LING_SET_PWA_ORIENTATION__?: (value: 'system' | 'portrait' | 'landscape') => 'system' | 'portrait' | 'landscape';
    __LING_UPDATE_PWA_MANIFEST__?: () => void;
};

const normalizePwaOrientation = (value: unknown): 'system' | 'portrait' | 'landscape' => {
    return value === 'portrait' || value === 'landscape' ? value : 'system';
};

const TIME_FORMAT_OPTIONS: Option<'auto' | '12h' | '24h'>[] = [
    {
        id: 'auto',
        labelKey: 'settings.ling.visual.option.timeFormat.auto.label',
        descriptionKey: 'settings.ling.visual.option.timeFormat.auto.description',
    },
    {
        id: '24h',
        labelKey: 'settings.ling.visual.option.timeFormat.24h.label',
        descriptionKey: 'settings.ling.visual.option.timeFormat.24h.description',
    },
    {
        id: '12h',
        labelKey: 'settings.ling.visual.option.timeFormat.12h.label',
        descriptionKey: 'settings.ling.visual.option.timeFormat.12h.description',
    },
];

const WEEK_START_OPTIONS: Option<'auto' | 'monday' | 'sunday'>[] = [
    {
        id: 'auto',
        labelKey: 'settings.ling.visual.option.weekStart.auto.label',
        descriptionKey: 'settings.ling.visual.option.weekStart.auto.description',
    },
    {
        id: 'monday',
        labelKey: 'settings.ling.visual.option.weekStart.monday.label',
    },
    {
        id: 'sunday',
        labelKey: 'settings.ling.visual.option.weekStart.sunday.label',
    },
];

type VisibleSetting = 'theme' | 'windowControlsPosition' | 'pwaInstallName' | 'pwaOrientation' | 'mobileKeyboardMode' | 'timeFormat' | 'weekStart' | 'fontSize' | 'terminalFontSize' | 'editorFontSize' | 'spacing' | 'scrollbars' | 'inputBarOffset' | 'animatedActivityIndicators';

const UI_FONT_WEIGHT_LABEL_KEYS = {
    regular: 'settings.ling.visual.option.uiFontWeight.regular',
    balanced: 'settings.ling.visual.option.uiFontWeight.balanced',
    strong: 'settings.ling.visual.option.uiFontWeight.strong',
} as const satisfies Record<UiFontWeight, string>;

interface LingVisualSettingsProps {
    visibleSettings?: VisibleSetting[];
}

export const LingVisualSettings: React.FC<LingVisualSettingsProps> = ({ visibleSettings }) => {
    const { locale, locales, label, t } = useI18n();
    const { isMobile } = useDeviceInfo();
    const { browserTab } = usePwaDetection();
    const animatedActivityIndicators = useSessionDisplayStore((s) => s.animatedActivityIndicators);
    const setAnimatedActivityIndicators = useSessionDisplayStore((s) => s.setAnimatedActivityIndicators);

    const fontSize = useUIStore(state => state.fontSize);
    const setFontSize = useUIStore(state => state.setFontSize);
    const chatFontSize = useUIStore(state => state.chatFontSize);
    const setChatFontSize = useUIStore(state => state.setChatFontSize);
    const terminalFontSize = useUIStore(state => state.terminalFontSize);
    const setTerminalFontSize = useUIStore(state => state.setTerminalFontSize);
    const editorFontSize = useUIStore(state => state.editorFontSize);
    const setEditorFontSize = useUIStore(state => state.setEditorFontSize);
    const { uiFont, monoFont } = useFontPreferences();
    const setUiFont = useUIStore(state => state.setUiFont);
    const setMonoFont = useUIStore(state => state.setMonoFont);
    const customUiFont = useUIStore(state => state.customUiFont);
    const customMonoFont = useUIStore(state => state.customMonoFont);
    const setCustomUiFont = useUIStore(state => state.setCustomUiFont);
    const setCustomMonoFont = useUIStore(state => state.setCustomMonoFont);
    const uiFontWeight = useUIStore(state => state.uiFontWeight);
    const setUiFontWeight = useUIStore(state => state.setUiFontWeight);
    const webFontsBlocked = useEnterpriseMode();
    const inputBarOffset = useUIStore(state => state.inputBarOffset);
    const setInputBarOffset = useUIStore(state => state.setInputBarOffset);
    const mobileKeyboardMode = useUIStore(state => state.mobileKeyboardMode);
    const setMobileKeyboardMode = useUIStore(state => state.setMobileKeyboardMode);
    const timeFormatPreference = useUIStore(state => state.timeFormatPreference);
    const setTimeFormatPreference = useUIStore(state => state.setTimeFormatPreference);
    const weekStartPreference = useUIStore(state => state.weekStartPreference);
    const setWeekStartPreference = useUIStore(state => state.setWeekStartPreference);
    const alwaysShowScrollbars = useUIStore(state => state.alwaysShowScrollbars === true);
    const setAlwaysShowScrollbars = useUIStore(state => state.setAlwaysShowScrollbars);
    const showWindowControlsPosition = usesFramelessElectronChrome();

    const handleLocaleChange = React.useCallback((value: string) => {
        const next = locales.find((candidate) => candidate === value);
        if (!next) return;
        void saveAppearanceLocale(next);
    }, [locales]);


    const handleTimeFormatPreferenceChange = React.useCallback((value: 'auto' | '12h' | '24h') => {
        setTimeFormatPreference(value);
        void updateDesktopSettings({ timeFormatPreference: value });
    }, [setTimeFormatPreference]);

    const handleWeekStartPreferenceChange = React.useCallback((value: 'auto' | 'monday' | 'sunday') => {
        setWeekStartPreference(value);
        void updateDesktopSettings({ weekStartPreference: value });
    }, [setWeekStartPreference]);

    const shouldShow = (setting: VisibleSetting): boolean => {
        if (!visibleSettings) return true;
        return visibleSettings.includes(setting);
    };

    const isVSCode = isVSCodeRuntime();
    const hasThemeSettings = shouldShow('theme') && !isVSCode;
    const showWindowControlsPositionSetting = shouldShow('windowControlsPosition') && showWindowControlsPosition;
    const hasLocalizationSettings = shouldShow('theme') || shouldShow('timeFormat') || shouldShow('weekStart');
    const hasLayoutSettings = shouldShow('fontSize') || shouldShow('terminalFontSize') || shouldShow('editorFontSize') || shouldShow('spacing') || (shouldShow('scrollbars') && !hasThemeSettings) || (shouldShow('inputBarOffset') && isMobile);
    const showPwaInstallNameSetting = shouldShow('pwaInstallName') && isWebRuntime() && browserTab && !isDesktopShell() && !isVSCode;
    const showPwaOrientationSetting = shouldShow('pwaOrientation') && isWebRuntime() && !isDesktopShell() && !isVSCode;
    const showMobileKeyboardModeSetting = shouldShow('mobileKeyboardMode') && isWebRuntime() && !isDesktopShell() && !isVSCode && supportsMobileKeyboardResizeContent();
    const [pwaInstallName, setPwaInstallName] = React.useState('');
    const [pwaOrientation, setPwaOrientation] = React.useState<'system' | 'portrait' | 'landscape'>('system');
    const selectedTimeFormatLabel = React.useMemo(() => {
        const option = TIME_FORMAT_OPTIONS.find((item) => item.id === timeFormatPreference);
        return t(option?.labelKey ?? 'settings.ling.visual.option.timeFormat.auto.label');
    }, [timeFormatPreference, t]);
    const selectedWeekStartLabel = React.useMemo(() => {
        const option = WEEK_START_OPTIONS.find((item) => item.id === weekStartPreference);
        return t(option?.labelKey ?? 'settings.ling.visual.option.weekStart.auto.label');
    }, [weekStartPreference, t]);
    const selectedPwaOrientationLabel = React.useMemo(() => {
        const option = PWA_ORIENTATION_OPTIONS.find((item) => item.id === pwaOrientation);
        return option ? t(option.labelKey) : undefined;
    }, [pwaOrientation, t]);
    const selectedMobileKeyboardModeLabel = React.useMemo(() => {
        const option = MOBILE_KEYBOARD_MODE_OPTIONS.find((item) => item.id === mobileKeyboardMode);
        return option ? t(option.labelKey) : undefined;
    }, [mobileKeyboardMode, t]);

    const applyPwaInstallName = React.useCallback(async (value: string) => {
        if (typeof window === 'undefined') {
            return;
        }

        const win = window as PwaInstallNameWindow;
        const normalized = value.trim().replace(/\s+/g, ' ').slice(0, 64);
        const persistedValue = normalized;

        await updateDesktopSettings({ pwaAppName: persistedValue });

        if (typeof win.__LING_SET_PWA_INSTALL_NAME__ === 'function') {
            const resolved = win.__LING_SET_PWA_INSTALL_NAME__(persistedValue);
            setPwaInstallName(resolved);
            return;
        }

        setPwaInstallName(persistedValue || DEFAULT_PWA_INSTALL_NAME);
        win.__LING_UPDATE_PWA_MANIFEST__?.();
    }, []);

    const applyPwaOrientation = React.useCallback(async (value: 'system' | 'portrait' | 'landscape') => {
        if (typeof window === 'undefined') {
            return;
        }

        const win = window as PwaInstallNameWindow;
        const normalized = normalizePwaOrientation(value);

        await updateDesktopSettings({ pwaOrientation: normalized });

        if (typeof win.__LING_SET_PWA_ORIENTATION__ === 'function') {
            const resolved = win.__LING_SET_PWA_ORIENTATION__(normalized);
            setPwaOrientation(resolved);
            return;
        }

        setPwaOrientation(normalized);
        win.__LING_UPDATE_PWA_MANIFEST__?.();
    }, []);

    React.useEffect(() => {
        if (typeof window === 'undefined' || (!showPwaInstallNameSetting && !showPwaOrientationSetting && !showMobileKeyboardModeSetting)) {
            return;
        }

        let cancelled = false;

        const loadPwaInstallName = async () => {
            try {
                const settings = await loadDesktopSettings();

                if (!settings) {
                    if (!cancelled) {
                        setPwaInstallName(DEFAULT_PWA_INSTALL_NAME);
                    }
                    return;
                }

                const raw = settings.pwaAppName ?? '';
                const normalized = raw.trim().replace(/\s+/g, ' ').slice(0, 64);
                const orientation = normalizePwaOrientation(settings.pwaOrientation);
                const nextMobileKeyboardMode = normalizeMobileKeyboardMode(settings.mobileKeyboardMode);

                if (!cancelled) {
                    if (showPwaInstallNameSetting) {
                        setPwaInstallName(normalized || DEFAULT_PWA_INSTALL_NAME);
                    }
                    if (showPwaOrientationSetting) {
                        setPwaOrientation(orientation);
                    }
                    if (showMobileKeyboardModeSetting) {
                        setMobileKeyboardMode(nextMobileKeyboardMode);
                    }
                }
            } catch {
                if (!cancelled) {
                    if (showPwaInstallNameSetting) {
                        setPwaInstallName(DEFAULT_PWA_INSTALL_NAME);
                    }
                    if (showPwaOrientationSetting) {
                        setPwaOrientation('system');
                    }
                    if (showMobileKeyboardModeSetting) {
                        setMobileKeyboardMode('native');
                    }
                }
            }
        };

        void loadPwaInstallName();

        return () => {
            cancelled = true;
        };
    }, [setMobileKeyboardMode, showMobileKeyboardModeSetting, showPwaInstallNameSetting, showPwaOrientationSetting]);

    const scrollbarSetting = shouldShow('scrollbars') && !hasThemeSettings ? (
        <SettingsCheckboxRow
            checked={alwaysShowScrollbars}
            onChange={setAlwaysShowScrollbars}
            label={t('settings.ling.visual.field.alwaysShowScrollbars')}
            info={t('settings.ling.visual.field.alwaysShowScrollbarsHint')}
            settingsItem="appearance.scrollbars-vscode"
        />
    ) : null;

    const showWindowSettings = hasThemeSettings && (canSetWindowTransparency() || canSetAppIcon());
    const windowControls = showWindowControlsPositionSetting && <WindowControls inlineHint={showWindowSettings} />;
    return (
        <>
                {hasThemeSettings && <ThemeAppearancePicker />}
                {showWindowSettings && <WindowAppearanceSettings>{windowControls}</WindowAppearanceSettings>}

                {hasLayoutSettings && (
                    <SettingsSection title={t('settings.ling.visual.section.densityAndType')} contentClassName={SETTINGS_FIELDS_STACK_CLASS}>
                        {(shouldShow('fontSize') && !isMobile) || shouldShow('terminalFontSize') ? (
                            <>
                                {shouldShow('fontSize') && !isMobile && (
                                    <SettingsFieldRow
                                        label={t('settings.ling.visual.field.interfaceFont')}
                                        description={uiFont === CUSTOM_FONT_ID ? t('settings.ling.visual.field.customFontHint') : t('settings.ling.visual.field.interfaceFontHint')}
                                        controlClassName="flex-wrap"
                                    >
                                        <Select value={uiFont} onValueChange={(value) => setUiFont(value as UiFontOption)}>
                                            <SelectTrigger aria-label={t('settings.ling.visual.field.selectInterfaceFontAria')} className={SETTINGS_SELECT_TRIGGER_CLASS}>
                                                <SelectValue>{uiFont === CUSTOM_FONT_ID ? t('settings.ling.visual.field.customFont') : fontOptionLabel(UI_FONT_OPTIONS.find((option) => option.id === uiFont), t)}</SelectValue>
                                            </SelectTrigger>
                                            <SelectContent>
                                                {UI_FONT_OPTIONS.map((option) => (
                                                    <SelectItem key={option.id} value={option.id} disabled={webFontsBlocked && Boolean(option.source)}>
                                                        <span style={{ fontFamily: option.stack }}>{fontOptionLabel(option, t)}</span>
                                                    </SelectItem>
                                                ))}
                                                <SelectItem value={CUSTOM_FONT_ID}>{t('settings.ling.visual.field.customFont')}</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <Button size="sm"
                                            type="button"
                                            variant="ghost"
                                            onClick={() => setUiFont(DEFAULT_UI_FONT)}
                                            disabled={uiFont === DEFAULT_UI_FONT}
                                            className={SETTINGS_RESET_BUTTON_CLASS}
                                            aria-label={t('settings.ling.visual.actions.resetInterfaceFontAria')}
                                            title={t('settings.common.actions.reset')}
                                        >
                                            <Icon name="restart" className="h-3.5 w-3.5" />
                                        </Button>
                                        {uiFont === CUSTOM_FONT_ID ? (
                                            <Input
                                                value={customUiFont}
                                                onChange={(event) => setCustomUiFont(event.target.value)}
                                                placeholder={t('settings.ling.visual.field.customFontPlaceholder')}
                                                aria-label={t('settings.ling.visual.field.customFontAria')}
                                                spellCheck={false}
                                                autoComplete="off"
                                                className="h-8 basis-full rounded-md px-3"
                                            />
                                        ) : null}
                                    </SettingsFieldRow>
                                )}
                                {shouldShow('terminalFontSize') && (
                                    <SettingsFieldRow
                                        label={t('settings.ling.visual.field.codeFont')}
                                        description={monoFont === CUSTOM_FONT_ID ? t('settings.ling.visual.field.customFontHint') : t('settings.ling.visual.field.codeFontHint')}
                                        controlClassName="flex-wrap"
                                    >
                                        <Select value={monoFont} onValueChange={(value) => setMonoFont(value as MonoFontOption)}>
                                            <SelectTrigger aria-label={t('settings.ling.visual.field.selectCodeFontAria')} className={SETTINGS_SELECT_TRIGGER_CLASS}>
                                                <SelectValue>{monoFont === CUSTOM_FONT_ID ? t('settings.ling.visual.field.customFont') : fontOptionLabel(CODE_FONT_OPTIONS.find((option) => option.id === monoFont), t)}</SelectValue>
                                            </SelectTrigger>
                                            <SelectContent>
                                                {CODE_FONT_OPTIONS.map((option) => (
                                                    <SelectItem key={option.id} value={option.id} disabled={webFontsBlocked && Boolean(option.source)}>
                                                        <span style={{ fontFamily: option.stack }}>{fontOptionLabel(option, t)}</span>
                                                    </SelectItem>
                                                ))}
                                                <SelectItem value={CUSTOM_FONT_ID}>{t('settings.ling.visual.field.customFont')}</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <Button size="sm"
                                            type="button"
                                            variant="ghost"
                                            onClick={() => setMonoFont(DEFAULT_MONO_FONT)}
                                            disabled={monoFont === DEFAULT_MONO_FONT}
                                            className={SETTINGS_RESET_BUTTON_CLASS}
                                            aria-label={t('settings.ling.visual.actions.resetCodeFontAria')}
                                            title={t('settings.common.actions.reset')}
                                        >
                                            <Icon name="restart" className="h-3.5 w-3.5" />
                                        </Button>
                                        {monoFont === CUSTOM_FONT_ID ? (
                                            <Input
                                                value={customMonoFont}
                                                onChange={(event) => setCustomMonoFont(event.target.value)}
                                                placeholder={t('settings.ling.visual.field.customFontPlaceholder')}
                                                aria-label={t('settings.ling.visual.field.customFontAria')}
                                                spellCheck={false}
                                                autoComplete="off"
                                                className="h-8 basis-full rounded-md px-3"
                                            />
                                        ) : null}
                                    </SettingsFieldRow>
                                )}
                            </>
                        ) : null}
                        {webFontsBlocked && ((shouldShow('fontSize') && !isMobile) || shouldShow('terminalFontSize')) ? (
                            <p className={SETTINGS_HELPER_CLASS}>{t('settings.ling.visual.field.webFontsEnterprise')}</p>
                        ) : null}

                        {(shouldShow('fontSize') && !isMobile) || shouldShow('terminalFontSize') || shouldShow('editorFontSize') ? (
                            <>
                                {shouldShow('fontSize') && !isMobile && (
                                    <SettingsFieldRow
                                        label={t('settings.ling.visual.field.interfaceFontSize')}
                                        settingsItem="appearance.interface-font-size"
                                    >
                                        <div className={SETTINGS_NUMBER_STEPPER_ROW_CLASS}>
                                            <NumberInput
                                                hideDesktopButtons
                                                deferExternalValueWhileFocused
                                                value={fontSize}
                                                onValueChange={setFontSize}
                                                min={50}
                                                max={200}
                                                step={5}
                                                className="w-16 typography-ui-label"
                                                aria-label={t('settings.ling.visual.field.fontSizePercentageAria')}
                                            />
                                            <span className={SETTINGS_NUMBER_UNIT_CLASS}>%</span>
                                            <Button size="sm"
                                                type="button"
                                                variant="ghost"
                                                onClick={() => setFontSize(100)}
                                                disabled={fontSize === 100}
                                                className={SETTINGS_RESET_BUTTON_CLASS}
                                                aria-label={t('settings.ling.visual.actions.resetFontSizeAria')}
                                                title={t('settings.common.actions.reset')}
                                            >
                                                <Icon name="restart" className="h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    </SettingsFieldRow>
                                )}
                                {shouldShow('fontSize') && !isMobile && (
                                    <SettingsFieldRow
                                        label={t('settings.ling.visual.field.chatFontSize')}
                                        settingsItem="appearance.chat-font-size"
                                    >
                                        <div className={SETTINGS_NUMBER_STEPPER_ROW_CLASS}>
                                            <NumberInput
                                                hideDesktopButtons
                                                deferExternalValueWhileFocused
                                                value={chatFontSize}
                                                onValueChange={setChatFontSize}
                                                min={50}
                                                max={200}
                                                step={5}
                                                className="w-16 typography-ui-label"
                                                aria-label={t('settings.ling.visual.field.chatFontSizePercentageAria')}
                                            />
                                            <span className={SETTINGS_NUMBER_UNIT_CLASS}>%</span>
                                            <Button size="sm"
                                                type="button"
                                                variant="ghost"
                                                onClick={() => setChatFontSize(100)}
                                                disabled={chatFontSize === 100}
                                                className={SETTINGS_RESET_BUTTON_CLASS}
                                                aria-label={t('settings.ling.visual.actions.resetChatFontSizeAria')}
                                                title={t('settings.common.actions.reset')}
                                            >
                                                <Icon name="restart" className="h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    </SettingsFieldRow>
                                )}
                                {shouldShow('fontSize') && !isMobile && (
                                    <SettingsFieldRow
                                        label={t('settings.ling.visual.field.interfaceFontWeight')}
                                        info={t('settings.ling.visual.field.interfaceFontWeightInfo')}
                                        settingsItem="appearance.interface-font-weight"
                                    >
                                        <SettingsChipGroup
                                            value={uiFontWeight}
                                            onChange={setUiFontWeight}
                                            aria-label={t('settings.ling.visual.field.interfaceFontWeight')}
                                            options={UI_FONT_WEIGHT_OPTIONS.map((weight) => ({
                                                value: weight,
                                                label: t(UI_FONT_WEIGHT_LABEL_KEYS[weight]),
                                            }))}
                                        />
                                    </SettingsFieldRow>
                                )}
                                {shouldShow('terminalFontSize') && (
                                    <SettingsFieldRow
                                        label={t('settings.ling.visual.field.terminalFontSize')}
                                        settingsItem="appearance.terminal-font-size"
                                    >
                                        <div className={SETTINGS_NUMBER_STEPPER_ROW_CLASS}>
                                            <NumberInput
                                                hideDesktopButtons
                                                deferExternalValueWhileFocused
                                                aria-label={t('settings.ling.visual.field.terminalFontSize')}
                                                value={terminalFontSize}
                                                onValueChange={setTerminalFontSize}
                                                min={9}
                                                max={52}
                                                step={1}
                                                className="w-16 typography-ui-label"
                                            />
                                            <span className={SETTINGS_NUMBER_UNIT_CLASS}>px</span>
                                            <Button size="sm"
                                                type="button"
                                                variant="ghost"
                                                onClick={() => setTerminalFontSize(14)}
                                                disabled={terminalFontSize === 14}
                                                className={SETTINGS_RESET_BUTTON_CLASS}
                                                aria-label={t('settings.ling.visual.actions.resetTerminalFontSizeAria')}
                                                title={t('settings.common.actions.reset')}
                                            >
                                                <Icon name="restart" className="h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    </SettingsFieldRow>
                                )}
                                {shouldShow('editorFontSize') && (
                                    <SettingsFieldRow
                                        label={t('settings.ling.visual.field.editorFontSize')}
                                        settingsItem="appearance.editor-font-size"
                                    >
                                        <div className={SETTINGS_NUMBER_STEPPER_ROW_CLASS}>
                                            <NumberInput
                                                hideDesktopButtons
                                                deferExternalValueWhileFocused
                                                aria-label={t('settings.ling.visual.field.editorFontSize')}
                                                value={editorFontSize}
                                                onValueChange={setEditorFontSize}
                                                min={9}
                                                max={32}
                                                step={1}
                                                className="w-16 typography-ui-label"
                                            />
                                            <span className={SETTINGS_NUMBER_UNIT_CLASS}>px</span>
                                            <Button size="sm"
                                                type="button"
                                                variant="ghost"
                                                onClick={() => setEditorFontSize(DEFAULT_EDITOR_FONT_SIZE)}
                                                disabled={editorFontSize === DEFAULT_EDITOR_FONT_SIZE}
                                                className={SETTINGS_RESET_BUTTON_CLASS}
                                                aria-label={t('settings.ling.visual.actions.resetEditorFontSizeAria')}
                                                title={t('settings.common.actions.reset')}
                                            >
                                                <Icon name="restart" className="h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    </SettingsFieldRow>
                                )}
                            </>
                        ) : null}

                        {shouldShow('spacing') || (shouldShow('inputBarOffset') && isMobile) ? (
                            <>
                                {shouldShow('spacing') && <SpacingAndLineHeightFields />}
                                {shouldShow('inputBarOffset') && isMobile && (
                                    <SettingsFieldRow
                                        label={t('settings.ling.visual.field.inputBarOffset')}
                                        info={t('settings.ling.visual.field.inputBarOffsetTooltip')}
                                        settingsItem="appearance.input-bar-offset"
                                    >
                                        <div className={SETTINGS_NUMBER_STEPPER_ROW_CLASS}>
                                            <NumberInput
                                                value={inputBarOffset}
                                                onValueChange={setInputBarOffset}
                                                min={0}
                                                max={100}
                                                step={5}
                                                className="w-16 typography-ui-label"
                                            />
                                            <span className={SETTINGS_NUMBER_UNIT_CLASS}>px</span>
                                            <Button size="sm"
                                                type="button"
                                                variant="ghost"
                                                onClick={() => setInputBarOffset(0)}
                                                disabled={inputBarOffset === 0}
                                                className={SETTINGS_RESET_BUTTON_CLASS}
                                                aria-label={t('settings.ling.visual.actions.resetInputBarOffsetAria')}
                                                title={t('settings.common.actions.reset')}
                                            >
                                                <Icon name="restart" className="h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    </SettingsFieldRow>
                                )}
                            </>
                        ) : null}
                        {scrollbarSetting}
                    </SettingsSection>
                )}

                {hasLocalizationSettings && (
                    <SettingsSection title={t('settings.ling.visual.section.localization')}>
                        <>
                            <SettingsFieldRow
                                label={t('settings.appearance.language.label')}
                                description={t('settings.appearance.language.description')}
                                settingsItem="appearance.language"
                            >
                                <Select value={locale} onValueChange={handleLocaleChange}>
                                    <SelectTrigger aria-label={t('settings.appearance.language.select')} className={SETTINGS_SELECT_TRIGGER_CLASS}>
                                        <SelectValue>{label(locale)}</SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                        {locales.map((availableLocale) => (
                                            <SelectItem key={availableLocale} value={availableLocale}>
                                                {label(availableLocale)}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </SettingsFieldRow>

                            {(shouldShow('timeFormat') || shouldShow('weekStart')) && (
                                <div className={SETTINGS_FIELDS_STACK_CLASS}>
                                    {shouldShow('timeFormat') && (
                                        <SettingsFieldRow
                                            label={t('settings.ling.visual.field.timeFormat')}
                                            settingsItem="appearance.time-format"
                                        >
                                            <Select value={timeFormatPreference} onValueChange={(value: 'auto' | '12h' | '24h') => handleTimeFormatPreferenceChange(value)}>
                                                <SelectTrigger aria-label={t('settings.ling.visual.field.selectTimeFormatAria')} className={SETTINGS_SELECT_TRIGGER_CLASS}>
                                                    <SelectValue>{selectedTimeFormatLabel}</SelectValue>
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {TIME_FORMAT_OPTIONS.map((option) => (
                                                        <SelectItem key={option.id} value={option.id}>{t(option.labelKey)}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </SettingsFieldRow>
                                    )}

                                    {shouldShow('weekStart') && (
                                        <SettingsFieldRow
                                            label={t('settings.ling.visual.field.weekStartsOn')}
                                            settingsItem="appearance.week-start"
                                        >
                                            <Select value={weekStartPreference} onValueChange={(value: 'auto' | 'monday' | 'sunday') => handleWeekStartPreferenceChange(value)}>
                                                <SelectTrigger aria-label={t('settings.ling.visual.field.selectWeekStartAria')} className={SETTINGS_SELECT_TRIGGER_CLASS}>
                                                    <SelectValue>{selectedWeekStartLabel}</SelectValue>
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {WEEK_START_OPTIONS.map((option) => (
                                                        <SelectItem key={option.id} value={option.id}>{t(option.labelKey)}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </SettingsFieldRow>
                                    )}
                                </div>
                            )}
                        </>
                    </SettingsSection>
                )}

                {shouldShow('animatedActivityIndicators') && (
                    <SettingsSection
                        title={t('settings.ling.visual.section.sessionActivity')}
                        settingsItem="appearance.session-activity"
                        contentClassName={SETTINGS_OPTION_STACK_CLASS}
                    >
                        <SettingsCheckboxRow
                            checked={animatedActivityIndicators}
                            onChange={setAnimatedActivityIndicators}
                            label={t('settings.ling.visual.field.animatedActivityIndicators')}
                            ariaLabel={t('settings.ling.visual.field.animatedActivityIndicatorsAria')}
                            info={t('settings.ling.visual.field.animatedActivityIndicatorsInfo')}
                            settingsItem="appearance.animated-activity-indicators"
                        />
                    </SettingsSection>
                )}

                {shouldShow('animatedActivityIndicators') && <ActivityVisualSettings composer={!isMobile && !isVSCode} />}

                {!showWindowSettings && windowControls && (
                    <SettingsSection
                        title={t('settings.ling.desktopNetwork.field.windowControls')}
                        info={t('settings.ling.desktopNetwork.field.windowControlsPositionDescription')}
                    >
                        {windowControls}
                    </SettingsSection>
                )}

                {(showPwaInstallNameSetting || showPwaOrientationSetting || showMobileKeyboardModeSetting) && (
                    <SettingsSection title={t('settings.ling.visual.section.appInstall')} contentClassName={SETTINGS_FIELDS_STACK_CLASS}>

                    {showPwaInstallNameSetting && (
                        <SettingsFieldRow
                            label={t('settings.ling.visual.field.installAppName')}
                            info={t('settings.ling.visual.field.installAppNameHint')}
                            settingsItem="appearance.pwa-install-name"
                            alignEnd={false}
                            controlClassName={SETTINGS_CONTROL_CLUSTER_CLASS}
                        >
                            <Input
                                value={pwaInstallName}
                                onChange={(event) => {
                                    setPwaInstallName(event.target.value);
                                }}
                                onBlur={() => {
                                    void applyPwaInstallName(pwaInstallName);
                                }}
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter') {
                                        event.preventDefault();
                                        void applyPwaInstallName(pwaInstallName);
                                    }
                                }}
                                className="min-w-0 flex-1"
                                maxLength={64}
                                aria-label={t('settings.ling.visual.field.pwaInstallAppNameAria')}
                            />
                            <Button size="sm"
                                type="button"
                                variant="ghost"
                                onClick={() => {
                                    setPwaInstallName(DEFAULT_PWA_INSTALL_NAME);
                                    void applyPwaInstallName('');
                                }}
                                className={SETTINGS_RESET_BUTTON_CLASS}
                                aria-label={t('settings.ling.visual.actions.resetInstallAppNameAria')}
                                title={t('settings.common.actions.reset')}
                            >
                                <Icon name="restart" className="h-3.5 w-3.5" />
                            </Button>
                        </SettingsFieldRow>
                    )}

                    {showPwaOrientationSetting && (
                        <SettingsFieldRow
                            label={t('settings.ling.visual.field.installOrientation')}
                            description={t('settings.ling.visual.field.installOrientationHint')}
                            settingsItem="appearance.pwa-orientation"
                            alignEnd={false}
                            controlClassName={SETTINGS_CONTROL_CLUSTER_CLASS}
                        >
                            <Select
                                value={pwaOrientation}
                                onValueChange={(value) => {
                                    const orientation = normalizePwaOrientation(value);
                                    setPwaOrientation(orientation);
                                    void applyPwaOrientation(orientation);
                                }}
                            >
                                <SelectTrigger aria-label={t('settings.ling.visual.field.pwaInstallOrientationAria')} className={SETTINGS_SELECT_TRIGGER_CLASS}>
                                    <SelectValue placeholder={t('settings.ling.visual.field.selectOrientationPlaceholder')}>
                                        {selectedPwaOrientationLabel}
                                    </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                    {PWA_ORIENTATION_OPTIONS.map((option) => (
                                        <SelectItem key={option.id} value={option.id}>
                                            {t(option.labelKey)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Button size="sm"
                                type="button"
                                variant="ghost"
                                onClick={() => {
                                    setPwaOrientation('system');
                                    void applyPwaOrientation('system');
                                }}
                                disabled={pwaOrientation === 'system'}
                                className={SETTINGS_RESET_BUTTON_CLASS}
                                aria-label={t('settings.ling.visual.actions.resetInstallOrientationAria')}
                                title={t('settings.common.actions.reset')}
                            >
                                <Icon name="restart" className="h-3.5 w-3.5" />
                            </Button>
                        </SettingsFieldRow>
                    )}

                    {showMobileKeyboardModeSetting && (
                        <SettingsFieldRow
                            label={t('settings.ling.visual.field.mobileKeyboardMode')}
                            info={t('settings.ling.visual.field.mobileKeyboardModeHint')}
                            settingsItem="appearance.mobile-keyboard-mode"
                            alignEnd={false}
                            controlClassName={SETTINGS_CONTROL_CLUSTER_CLASS}
                        >
                            <Select
                                value={mobileKeyboardMode}
                                onValueChange={(value) => {
                                    const mode = normalizeMobileKeyboardMode(value);
                                    setMobileKeyboardMode(mode);
                                    void updateDesktopSettings({ mobileKeyboardMode: mode });
                                }}
                            >
                                <SelectTrigger aria-label={t('settings.ling.visual.field.mobileKeyboardModeAria')} className={SETTINGS_SELECT_TRIGGER_CLASS}>
                                    <SelectValue placeholder={t('settings.ling.visual.field.selectMobileKeyboardModePlaceholder')}>
                                        {selectedMobileKeyboardModeLabel}
                                    </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                    {MOBILE_KEYBOARD_MODE_OPTIONS.map((option) => (
                                        <SelectItem key={option.id} value={option.id}>
                                            {t(option.labelKey)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Button size="sm"
                                type="button"
                                variant="ghost"
                                onClick={() => {
                                    setMobileKeyboardMode('native');
                                    void updateDesktopSettings({ mobileKeyboardMode: 'native' });
                                }}
                                disabled={mobileKeyboardMode === 'native'}
                                className={SETTINGS_RESET_BUTTON_CLASS}
                                aria-label={t('settings.ling.visual.actions.resetMobileKeyboardModeAria')}
                                title={t('settings.common.actions.reset')}
                            >
                                <Icon name="restart" className="h-3.5 w-3.5" />
                            </Button>
                        </SettingsFieldRow>
                    )}
                    </SettingsSection>
                )}
        </>
    );
};
