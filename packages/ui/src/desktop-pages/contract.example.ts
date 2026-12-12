import type { ComponentProps } from "react";
import type { PageLoader } from "./contract.js";
type SettingsProps = ComponentProps<typeof import("@/SettingsPage.js").SettingsPage>;
export const loadSettings: PageLoader<SettingsProps> = async () =>
  (await import("@/SettingsPage.js")).SettingsPage;
