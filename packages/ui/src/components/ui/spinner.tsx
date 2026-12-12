import Loader from "@/components/kokonutui/loader.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";

function Spinner({ className, ...props }: React.ComponentProps<typeof Loader>) {
  const { intl } = useLingIntl();
  return (
    <Loader
      role="status"
      aria-label={intl.formatMessage({ id: "common.loading" })}
      className={className}
      {...props}
    />
  );
}

export { Spinner, Loader as LoadingIcon };
