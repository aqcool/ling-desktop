import { lineIconMarkup, type KubaiIconData } from "kubai-icons/runtime"

// Keep toggled controls distinct without reintroducing a fill.
const bold = new Set(["star-fill", "pushpin-2-fill", "fire-fill", "target-fill", "ai-agent-fill"])

export function iconMarkup(icon: KubaiIconData, name: string, id = `oc-glyph-${name}`) {
  const markup = bold.has(name) ? lineIconMarkup(icon, { variant: "outline", strokeWidth: 3 }) : icon.markup
  return markup.replaceAll("__K__", id)
}
