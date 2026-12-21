import { animate, triggerHost, uid, type KubaiIconData } from "kubai-icons/runtime"
import { iconMarkup } from "./iconMarkup"
import { iconGlyphs } from "./sprite"

const glyphs: Readonly<Record<string, KubaiIconData>> = iconGlyphs

// Keep <use> in place. Native copy buttons change its href while still hovered.
function play(host: Element, update: () => void) {
  if (host.matches(':disabled, [aria-disabled="true"]')) return
  for (const use of host.querySelectorAll('svg:not(.animate-spin) > use[href^="#oc-"]')) {
    const href = use.getAttribute("href")
    const name = href?.slice(4)
    if (!name || !Object.hasOwn(glyphs, name)) continue
    const icon = glyphs[name]
    if (triggerHost(use, icon, "auto") !== host) continue

    const layer = document.createElementNS("http://www.w3.org/2000/svg", "g")
    layer.setAttribute("data-kubai-motion", "")
    layer.innerHTML = iconMarkup(icon, name, uid())
    use.after(layer)
    const controller = animate(layer, icon, { variant: "outline" })
    const observer = new MutationObserver(update)
    observer.observe(use, { attributes: true, attributeFilter: ["href"] })
    function destroy() {
      observer.disconnect()
      controller.destroy()
      layer.remove()
    }
    controller.hover(true)
    return { controller, destroy, isCurrent: () => layer.isConnected && use.getAttribute("href") === href, cleanup: 0 }
  }
}

// Delegate across React and native chat so long transcripts need no per-icon listeners.
export function installIconMotion() {
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")
  let pointer: Element | null = null
  let focus: Element | null = null
  let tap: Element | null = null
  let tapTimer = 0
  const active = new Map<Element, NonNullable<ReturnType<typeof play>>>()

  function update() {
    for (const [host, motion] of active) {
      if (!host.isConnected || reduced?.matches || !motion.isCurrent()) {
        window.clearTimeout(motion.cleanup)
        motion.destroy()
        active.delete(host)
      } else if (host === pointer || host === focus || host === tap) {
        window.clearTimeout(motion.cleanup)
        motion.cleanup = 0
        motion.controller.hover(true)
      } else if (!motion.cleanup) {
        motion.controller.hover(false)
        // Reuse the layer on rapid re-entry while the motion settles.
        motion.cleanup = window.setTimeout(() => {
          motion.destroy()
          active.delete(host)
        }, 400)
      }
    }
    if (reduced?.matches) return
    for (const host of [pointer, focus, tap]) {
      if (!host?.isConnected || active.has(host)) continue
      const motion = play(host, update)
      if (motion) active.set(host, motion)
    }
  }

  function handle(event: Event) {
    const target = event.target
    if (!(target instanceof Element)) return
    const host = triggerHost(target, { name: "" }, "auto")
    if (event.type === "click") {
      const { pointerType } = event as PointerEvent
      const touch = pointerType ? pointerType !== "mouse" : window.matchMedia?.("(hover: none)").matches
      if (!host || !touch || reduced?.matches) return
      tap = host
      window.clearTimeout(tapTimer)
      tapTimer = window.setTimeout(() => {
        tap = null
        update()
      }, 600)
    } else if (event.type.startsWith("pointer")) {
      const { pointerType, relatedTarget } = event as PointerEvent
      if (pointerType && pointerType !== "mouse") return
      if (event.type === "pointerout" && relatedTarget instanceof Node && host?.contains(relatedTarget)) return
      const next = event.type === "pointerover" ? host : null
      if (next === pointer) return
      pointer = next
    } else {
      focus = event.type === "focusin" && target.matches(":focus-visible") ? host : null
    }
    update()
  }
  for (const type of ["pointerover", "pointerout", "focusin", "focusout", "click"]) {
    document.addEventListener(type, handle, true)
  }
  reduced?.addEventListener?.("change", update)
}
