import type { ApplicationIcon } from "@ling/shared";
import foldIndigo from "./assets/application-icons/fold-indigo.png";
import foldCoral from "./assets/application-icons/fold-coral.png";
import relayDark from "./assets/application-icons/relay-dark.png";
import relayLight from "./assets/application-icons/relay-light.png";

export const applicationIconUrls: Record<ApplicationIcon, string> = {
  "fold-indigo": foldIndigo,
  "fold-coral": foldCoral,
  "relay-dark": relayDark,
  "relay-light": relayLight,
};

const requestedIcon = new URLSearchParams(globalThis.location?.search).get("applicationIcon");
export const startupIconUrl =
  requestedIcon && Object.hasOwn(applicationIconUrls, requestedIcon)
    ? applicationIconUrls[requestedIcon as ApplicationIcon]
    : foldIndigo;
