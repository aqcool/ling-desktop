import { TID_TASK_NEW_BUTTON } from "@ling/shared/test-ids";
import NewTaskIcon from "kubai-icons-react/line/icons/message-square-plus";
import CommandButton, { Keycap } from "@/components/kokonutui/command-button.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { useShortcutCommandLabel } from "@/shortcuts/useShortcutBindings.js";

export function NewTaskButtonGroup({
  onCreateTask,
  disabled = false,
}: {
  onCreateTask: () => void;
  disabled?: boolean;
}) {
  const { intl } = useLingIntl();
  const newTaskShortcutLabel = useShortcutCommandLabel("newTask");
  return (
    <CommandButton
      type="button"
      variant="ghost"
      size="lg"
      disabled={disabled}
      aria-disabled={disabled}
      data-testid={TID_TASK_NEW_BUTTON}
      onClick={onCreateTask}
      className="w-full cursor-pointer justify-start overflow-hidden rounded-xl px-3 active:bg-selected disabled:text-foreground-subtle"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2 text-ui-base">
        <NewTaskIcon size={16} trigger="auto" className="shrink-0" />
        <span className="truncate">{intl.formatMessage({ id: "taskList.newThread" })}</span>
        <Keycap className="ml-auto border-transparent bg-transparent px-0 shadow-none">
          {newTaskShortcutLabel}
        </Keycap>
      </span>
    </CommandButton>
  );
}
