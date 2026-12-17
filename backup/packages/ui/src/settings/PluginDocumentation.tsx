import type { IPiPackagesService, PiGalleryPackage, PiInstalledPackage } from "@ling/services";
import { cjk } from "@streamdown/cjk";
import { ExternalLink, FolderGit2 } from "lucide-react";
import { useEffect, useState } from "react";
import { defaultRehypePlugins, Streamdown } from "streamdown";
import { Button } from "@/components/ui/button.js";
import { usePlatform } from "@/hooks/usePlatform.js";
import { useServices } from "@/hooks/useServices.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";

function webUrl(value?: string, baseUrl?: string) {
  if (!value || value.startsWith("#")) return;
  const url = URL.parse(value, baseUrl);
  if (url?.protocol === "https:" || url?.protocol === "http:") return url.href;
}

export function PluginDocumentation({
  pkg,
  gallery,
  workspacePath,
}: {
  pkg: PiInstalledPackage | PiGalleryPackage;
  gallery: PiGalleryPackage | null;
  workspacePath?: string;
}) {
  const platform = usePlatform();
  const { piPackagesService } = useServices();
  const { locale } = useLingIntl();
  const zh = locale.startsWith("zh");
  const [doc, setDoc] = useState<Awaited<ReturnType<IPiPackagesService["readReadme"]>>>(null);
  useEffect(() => {
    if (!piPackagesService) return;
    let active = true;
    const target =
      "scope" in pkg
        ? { source: pkg.source, scope: pkg.scope, workspacePath }
        : { name: pkg.name, version: pkg.version };
    void piPackagesService
      .readReadme(target, locale)
      .catch(() => null)
      .then((result) => {
        if (active) setDoc(result);
      });
    return () => {
      active = false;
    };
  }, [piPackagesService, pkg, locale, workspacePath]);

  const links = gallery ?? pkg;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {[
          { url: webUrl(gallery?.npmUrl), label: "npm", Icon: ExternalLink },
          {
            url: webUrl(links.repository),
            label: zh ? "代码仓库" : "Repository",
            Icon: FolderGit2,
          },
          { url: webUrl(links.homepage), label: zh ? "主页" : "Homepage", Icon: ExternalLink },
        ].map(
          ({ url, label, Icon }) =>
            url && (
              <Button
                key={label}
                variant="ghost"
                size="sm"
                onClick={() => void platform.openExternal(url)}
              >
                <Icon />
                {label}
              </Button>
            ),
        )}
      </div>
      {doc && (
        <article
          data-testid="plugin-readme"
          className="min-w-0 wrap-anywhere border-t border-card-border pt-4 text-ui-base leading-relaxed"
        >
          <Streamdown
            mode="static"
            plugins={{ cjk }}
            controls={false}
            rehypePlugins={[defaultRehypePlugins.raw!, defaultRehypePlugins.sanitize!]}
            components={{
              source: () => null,
              a: ({ href, children }) => {
                const url = webUrl(href, doc.baseUrl);
                return url ? (
                  <a
                    href={url}
                    className="underline underline-offset-2"
                    onClick={(event) => {
                      event.preventDefault();
                      void platform.openExternal(url);
                    }}
                  >
                    {children}
                  </a>
                ) : (
                  <>{children}</>
                );
              },
              img: ({ src, alt, height, width }) => {
                const url = typeof src === "string" && webUrl(src, doc.baseUrl);
                return url ? (
                  <img
                    src={url}
                    alt={alt ?? ""}
                    style={{
                      height: Number(height) || undefined,
                      width: Number(width) || undefined,
                    }}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="inline-block max-w-full"
                  />
                ) : null;
              },
            }}
          >
            {doc.markdown}
          </Streamdown>
        </article>
      )}
    </>
  );
}
