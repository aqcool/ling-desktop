import { TID_TASK_NEW_BUTTON } from "@zcode/shared/test-ids";
import NewTaskIcon from "kubai-icons-react/line/icons/message-square-plus";
import CommandButton, { Keycap } from "@/components/kokonutui/command-button.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useShortcutCommandLabel } from "@/shortcuts/useShortcutBindings.js";

export function NewTaskButtonGroup({
  onCreateTask,
  disabled = false,
}: {
  onCreateTask: () => void;
  disabled?: boolean;
}) {
  const { intl } = useZCodeIntl();
  const newTaskShortcutLabel = useShortcutCommandLabel("newTask");
  return (
    <CommandButton
      type="button"
      disabled={disabled}
      aria-disabled={disabled}
      data-testid={TID_TASK_NEW_BUTTON}
      data-kubai-trigger=""
      onClick={onCreateTask}
      className="group h-9 w-full cursor-pointer overflow-hidden rounded-xl px-3 disabled:bg-selected disabled:text-foreground-subtle"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2 text-ui-base">
        <NewTaskIcon size={16} trigger="auto" className="shrink-0" />
        <span className="truncate">{intl.formatMessage({ id: "taskList.newThread" })}</span>
        <Keycap className="ml-auto border-current/10 bg-current/10 text-current/85 shadow-[0_1px_0_rgb(127_127_127/0.35)]">
          {newTaskShortcutLabel}
        </Keycap>
      </span>
    </CommandButton>
  );
}
