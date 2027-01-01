"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { ArrowUpRight } from "lucide-react";

import type { Popup } from "@/lib/content/schema";
import { SmartLink } from "@/components/smart-link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/** How long after a page opens the pop-up appears. */
const FIRST_DELAY = 2500;
/** Which "only once" pop-up this browser has already seen. */
const SEEN_KEY = "ves-popup-seen";
/** Never opens here: members sign in and download their certificate on these pages. */
const QUIET_PAGES = ["/registered-members/certificate-issue"];

// Storage can be blocked (private browsing); then "once" means once per page load.
const seenThisLoad = new Set<string>();
function hasSeen(id: string) {
  try {
    return localStorage.getItem(SEEN_KEY) === id || seenThisLoad.has(id);
  } catch {
    return seenThisLoad.has(id);
  }
}
function remember(id: string) {
  seenThisLoad.add(id);
  try {
    localStorage.setItem(SEEN_KEY, id);
  } catch {}
}

/** Don't open on a background tab, over another dialog, or while someone is typing. */
const isBusy = () =>
  document.hidden ||
  document.querySelector('[role="dialog"]') !== null ||
  document.activeElement?.matches("input, textarea, select") === true;

export function SitePopup({ popup }: { popup: Popup }) {
  const pathname = usePathname();
  const [state, setState] = React.useState({ page: pathname, open: false, shown: false });
  // A new page starts over: closed, and not yet shown here.
  if (state.page !== pathname) setState({ page: pathname, open: false, shown: false });

  const { open, shown } = state;
  const { repeat } = popup;
  const id = JSON.stringify([popup.title, popup.text, popup.url]);
  // Nor on the page its own button leads to.
  const enabled =
    popup.show &&
    popup.title !== "" &&
    !QUIET_PAGES.includes(pathname) &&
    popup.url.split(/[?#]/)[0] !== pathname;

  React.useEffect(() => {
    if (!enabled || open) return;
    const again = Number(repeat) * 1000; // NaN for "once" and "page"
    if (shown && !again) return;
    if (repeat === "once" && hasSeen(id)) return;

    let timer: ReturnType<typeof setTimeout>;
    const show = () => {
      if (isBusy()) {
        timer = setTimeout(show, 2000);
        return;
      }
      if (repeat === "once") remember(id);
      setState((s) => ({ ...s, open: true, shown: true }));
    };
    timer = setTimeout(show, shown ? again : FIRST_DELAY);
    return () => clearTimeout(timer);
  }, [enabled, open, shown, repeat, id, pathname]);

  const close = () => setState((s) => ({ ...s, open: false }));

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent
        className="overscroll-contain sm:max-w-md"
        // Stays until the ✕, its button or Esc: a tap or swipe on the page behind does nothing.
        onInteractOutside={(e) => e.preventDefault()}
        {...(popup.text ? {} : { "aria-describedby": undefined })}
      >
        <DialogTitle className="pr-8 text-3xl leading-tight text-ink">{popup.title}</DialogTitle>
        {popup.text && (
          <DialogDescription className="text-base leading-relaxed whitespace-pre-line">
            {popup.text}
          </DialogDescription>
        )}
        {popup.url && (
          <Button asChild size="lg" className="mt-2 w-full sm:w-fit">
            <SmartLink href={popup.url} onClick={close}>
              {popup.buttonLabel || "Learn more"} <ArrowUpRight />
            </SmartLink>
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
