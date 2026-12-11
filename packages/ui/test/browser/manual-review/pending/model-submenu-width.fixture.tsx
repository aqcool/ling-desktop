import { useState } from "react";
import { createRoot } from "react-dom/client";
import AIModelSelector from "@/components/kokonutui/ai-model-selector.js";
import { ZCodeIntlProvider } from "@/i18n/IntlProvider.js";
import "@/styles.css";

const params = new URLSearchParams(location.search);
document.documentElement.className =
  params.get("theme") === "light" ? "light theme-zai-light" : "dark theme-zai-dark";
const name =
  params.get("name") === "short"
    ? "GLM"
    : params.get("name") === "extreme"
      ? `GLM-${"LongModelName".repeat(20)}`
      : "GLM-5.3-Highspeed";
function Fixture() {
  const [selected, setSelected] = useState("text");
  return (
    <ZCodeIntlProvider initialLocale="en-US">
      <div className="p-8">
        <AIModelSelector
          groups={[
            {
              key: "custom",
              label: "Custom provider",
              items: [
                { key: "text", value: "text", name },
                { key: "vision", value: "vision", name, supportsVisionInput: true },
              ],
            },
          ]}
          value={selected}
          label="Models"
          onChange={setSelected}
          closeOnSelect
        />
        <output data-testid="selected">{selected}</output>
      </div>
    </ZCodeIntlProvider>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
