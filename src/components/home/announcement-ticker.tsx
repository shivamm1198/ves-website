"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight } from "lucide-react";

import { cn } from "@/lib/utils";
import type { LatestUpdate } from "@/lib/content/schema";
import { easeOut } from "@/components/motion";
import { SmartLink } from "@/components/smart-link";

type Announcement = LatestUpdate["items"][number];

/** How long each announcement stays before the next one rolls up. */
const SECONDS_EACH = 4;

/** The hero banner: one announcement at a time, rolling from bottom to top. */
export function AnnouncementTicker({ items }: { items: Announcement[] }) {
  const [step, setStep] = React.useState(0);
  const [paused, setPaused] = React.useState(false);
  const index = step % items.length;
  const current = items[index];

  React.useEffect(() => {
    if (paused || items.length < 2) return;
    const timer = setTimeout(() => setStep((s) => s + 1), SECONDS_EACH * 1000);
    return () => clearTimeout(timer);
  }, [step, paused, items.length]);

  return (
    // Holds still while it is being read or clicked.
    <div
      onPointerEnter={(e) => e.pointerType === "mouse" && setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="relative grid w-full max-w-xl overflow-hidden rounded-2xl border bg-white/90 shadow-xs backdrop-blur transition-colors has-[a:hover]:border-foreground/30"
    >
      {/* Unseen copies stacked in one cell keep the banner as tall as the longest one. */}
      {items.map((item, i) => (
        <div key={i} aria-hidden className="invisible [grid-area:1/1]">
          <Row item={item} />
        </div>
      ))}
      <AnimatePresence initial={false}>
        <motion.div
          key={step}
          initial={{ y: "100%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "-100%", opacity: 0 }}
          transition={{ duration: 0.5, ease: easeOut }}
          className="absolute inset-0 grid"
        >
          {current.url ? (
            <SmartLink href={current.url} className="group grid">
              <Row item={current} />
            </SmartLink>
          ) : (
            <Row item={current} />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Row({ item }: { item: Announcement }) {
  return (
    <div className="flex items-center gap-3 py-2 pr-4 pl-2">
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ink px-2.5 py-1 text-[10px] font-semibold tracking-[0.16em] text-gold-light uppercase">
        <span className="relative flex size-1.5" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-gold-light opacity-70" />
          <span className="relative inline-flex size-1.5 rounded-full bg-gold-light" />
        </span>
        {item.label || "Latest"}
      </span>
      <span className="min-w-0 flex-1 text-sm leading-snug text-foreground/80">
        {item.text}
        {item.date && (
          <span className="ml-2 text-xs whitespace-nowrap text-muted-foreground">{item.date}</span>
        )}
      </span>
      <ArrowRight
        className={cn(
          "size-4 shrink-0 text-gold-dark transition-transform group-hover:translate-x-0.5",
          !item.url && "invisible",
        )}
      />
    </div>
  );
}
