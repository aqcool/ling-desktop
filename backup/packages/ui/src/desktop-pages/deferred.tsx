import { lazy, Suspense } from "react";
import { LoadingIcon } from "@/components/ui/spinner.js";
import type { PageLoader } from "./contract.js";

export function deferredPage<P extends object>(load: PageLoader<P>) {
  const Page = lazy(async () => ({ default: await load() }));
  return function DeferredPage(props: P) {
    return (
      <Suspense
        fallback={
          <div className="grid h-full place-items-center" role="status" aria-busy="true">
            <LoadingIcon className="size-4 text-foreground-subtle" />
          </div>
        }
      >
        <Page {...props} />
      </Suspense>
    );
  };
}
