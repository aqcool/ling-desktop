/**
 * @author: @kokonutui
 * @description: Empty State
 * @version: 1.0.0
 * @date: 2026-11-08
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { FolderOpen, Plus } from "lucide-react";
import { cn } from "../lib/utils.js";
import Loader from "./loader.js";
import { motion, MotionConfig, AnimatePresence, LayoutGroup } from "motion/react";

export default function EmptyState({
  children,
  compact = false,
  loading = false,
  icon,
  className,
  ...props
}: ComponentProps<"div"> & { compact?: boolean; loading?: boolean; icon?: ReactNode }) {
  const ownId = useId();
  const morphId = useContext(CollectionId) ?? ownId;
  const [primed, setPrimed] = useState(false);
  return (
    <div
      onPointerEnter={() => setPrimed(true)}
      onPointerLeave={() => setPrimed(false)}
      onFocus={() => setPrimed(true)}
      onBlur={() => setPrimed(false)}
      className={cn(
        "flex min-w-0 items-center text-ui-base text-foreground-subtle",
        compact
          ? "gap-2 px-2.5 py-1 text-ui-sm"
          : "flex-col justify-center gap-3 rounded-2xl border border-dashed border-border bg-foreground/[0.015] px-4 py-7 text-center",
        className,
      )}
      {...props}
    >
      {!compact && !icon ? (
        <MotionConfig reducedMotion="user">
          <div aria-hidden="true">
            <Drawing primed={primed || !!loading} morphId={morphId} />
          </div>
        </MotionConfig>
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            "relative grid shrink-0 place-items-center text-foreground-subtlest",
            !compact && "size-10 rounded-xl border border-border bg-card shadow-xs",
          )}
        >
          {loading ? (
            <Loader className="size-5" />
          ) : (
            (icon ?? <FolderOpen className={compact ? "size-3.5" : "size-5"} />)
          )}
        </span>
      )}
      <div className="min-w-0">
        <AnimatePresence initial={false} mode="wait">
          <motion.div
            key={loading ? "loading" : "ready"}
            initial={{ y: 5, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -5, opacity: 0 }}
            transition={{ duration: 0.16 }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

const MORPH = { type: "spring", stiffness: 380, damping: 34 } as const;
const TILE = "linear-gradient(135deg, #8b5cf6, #ec4899)";
function Drawing({ morphId, primed }: { morphId: string; primed: boolean }) {
  const spread = primed ? 1.35 : 1;
  return (
    <div className="relative h-[92px] w-[150px]">
      {[-1, 1].map((side) => (
        <motion.div
          animate={{
            rotate: side * 7.5 * spread,
            x: side * 22 * spread,
            y: 6,
          }}
          className="absolute inset-x-4 top-2 h-[76px] rounded-2xl border border-zinc-200 bg-zinc-50 in-[.dark]:border-zinc-800 in-[.dark]:bg-zinc-900"
          initial={{ rotate: 0, x: 0, y: 0 }}
          key={side}
          transition={MORPH}
        />
      ))}
      <motion.div
        animate={{ y: primed ? -5 : 0 }}
        className="absolute inset-x-4 top-0 flex h-[80px] flex-col justify-between border border-zinc-300 border-dashed bg-white p-3 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.25)] in-[.dark]:border-zinc-700 in-[.dark]:bg-zinc-950"
        layoutId={morphId}
        style={{ borderRadius: 16 }}
        transition={MORPH}
      >
        <span
          className="flex size-7 items-center justify-center rounded-lg text-white"
          style={{ background: TILE }}
        >
          <Plus aria-hidden="true" className="size-4" />
        </span>
        <span className="flex flex-col gap-1.5">
          <span className="h-1.5 w-14 rounded-full bg-zinc-200 in-[.dark]:bg-zinc-800" />
          <span className="h-1.5 w-9 rounded-full bg-zinc-100 in-[.dark]:bg-zinc-900" />
        </span>
      </motion.div>
    </div>
  );
}

const CollectionId = createContext<string | null>(null);
export function EmptyStateCollection({ children }: { children: ReactNode }) {
  const id = useId();
  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id={id}>
        <CollectionId.Provider value={id}>{children}</CollectionId.Provider>
      </LayoutGroup>
    </MotionConfig>
  );
}
export function EmptyStateTarget({
  first,
  ...props
}: ComponentProps<typeof motion.span> & { first: boolean }) {
  const id = useContext(CollectionId);
  return <motion.span layoutId={first && id ? id : undefined} transition={MORPH} {...props} />;
}
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export function CollectionCount({ value, children }: { value: number; children: ReactNode }) {
  const previous = useRef(value);
  const up = value >= previous.current;
  useEffect(() => {
    previous.current = value;
  }, [value]);
  return (
    <span className="relative inline-flex overflow-hidden">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: up ? "-70%" : "70%", opacity: 0 }}
          initial={{ y: up ? "70%" : "-70%", opacity: 0 }}
          key={value}
          transition={{ duration: 0.2, ease: EASE_OUT }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
