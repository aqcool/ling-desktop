import { ArrowUpCircle, Ellipsis, Settings, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button.js";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";

export function PluginMenu({
  title,
  disabled,
  onSettings,
  onUpdate,
  onRemove,
}: {
  title: string;
  disabled: boolean;
  onSettings?: () => void;
  onUpdate?: () => void;
  onRemove?: () => void;
}) {
  const { intl, locale } = useLingIntl();
  const zh = locale.startsWith("zh");
  if (!onSettings && !onUpdate && !onRemove) return null;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-md"
          data-testid="plugin-more"
          aria-label={title + (zh ? "更多操作" : " options")}
          className="relative [@media(hover:hover)]:group-[&:not(:hover):not(:focus-within)]/plugin:opacity-0 data-[state=open]:opacity-100!"
        >
          <Ellipsis className="size-4 text-foreground-subtle" />
          {onUpdate && (
            <span className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-brand" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="data-[state=closed]:animate-none!">
        {onSettings && (
          <DropdownMenuItem data-testid="plugin-settings" onSelect={onSettings}>
            <Settings />
            {intl.formatMessage({ id: "settings.title" })}
          </DropdownMenuItem>
        )}
        {onUpdate && (
          <DropdownMenuItem disabled={disabled} onSelect={onUpdate}>
            <ArrowUpCircle />
            {zh ? "更新" : "Update"}
          </DropdownMenuItem>
        )}
        {onRemove && (onUpdate || onSettings) && <DropdownMenuSeparator />}
        {onRemove && (
          <DropdownMenuItem variant="destructive" disabled={disabled} onSelect={onRemove}>
            <Trash2 />
            {zh ? "卸载" : "Remove"}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
