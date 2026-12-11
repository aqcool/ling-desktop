import { Switch } from "@/components/ui/switch.js";

interface AutomationSwitchToggleProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  ariaLabel: string;
  color?: "green" | "blue";
  size?: "default" | "sm";
}

// Scheduled 曾单独实现 switch，导致关闭态轨道与滑块定位偏离 Automations；两页统一从这里渲染。
// 首页模板进入创建页时 switch 只有点击和 focus 反馈，鼠标悬浮无法识别为可交互控件。
export function AutomationSwitchToggle({
  checked,
  onChange,
  ariaLabel,
  color = "green",
  size = "default",
}: AutomationSwitchToggleProps) {
  return (
    <Switch
      checked={checked}
      onCheckedChange={onChange}
      size={size}
      aria-label={ariaLabel}
      data-testid="automation-switch-toggle"
      className={color === "green" ? "data-checked:bg-success" : "data-checked:bg-brand"}
    />
  );
}
