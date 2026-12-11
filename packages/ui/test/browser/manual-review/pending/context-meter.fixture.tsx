import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ContextMeterBar } from "@/components/kokonutui/ai-context-meter.js";
import { ChatContextUsage } from "@/chat-input-toolbar/contextUsage.js";
import { ZCodeIntlProvider, useZCodeIntl } from "@/i18n/IntlProvider.js";
import "@/styles.css";

const params = new URLSearchParams(location.search);
const dark = params.has("dark");
document.documentElement.className = dark ? "dark theme-zai-dark" : "light theme-zai-light";
function Fixture() {
  const { intl, locale } = useZCodeIntl();
  const [result, setResult] = useState("");
  const [used, setUsed] = useState(125000);
  return (
    <main className="grid h-screen place-items-center bg-background text-foreground">
      <div style={{ position: "fixed", bottom: 40, width: "min(24rem,95vw)" }}>
        <ContextMeterBar active>
          <button
            type="button"
            className="min-w-0 flex-1 text-left text-ui-sm text-foreground-subtle"
          >
            Pi
          </button>
          <ChatContextUsage
            selectedProvider="glm"
            intl={intl}
            locale={locale}
            taskUsage={{
              size: 200000,
              used,
              autoCompactThresholdTokens: params.has("unknown") ? null : 160000,
              breakdown:
                params.has("unknown") || result
                  ? undefined
                  : [
                      { source: "system_prompt", chars: 3100 },
                      { source: "system_tool_schemas", chars: 14200 },
                      { source: "meta_user_context", chars: 38600 },
                      { source: "messages", chars: 69100 },
                    ],
            }}
            onSendCompressionCommand={(cmd) => {
              setResult((old) => old + cmd);
              setUsed(20000);
            }}
            compressionDisabled={params.has("disabled")}
          />
        </ContextMeterBar>
      </div>
      <output>{result}</output>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  <ZCodeIntlProvider initialLocale={params.has("zh") ? "zh-CN" : "en-US"}>
    <Fixture />
  </ZCodeIntlProvider>,
);
