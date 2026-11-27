import { Navigation } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { Button, buttonVariants } from "@/components/ui/button";

const address = "Sangam Palace, Civil Lines, Prayagraj, Uttar Pradesh, India";
const coordinates = encodeURIComponent("25.449501488990823,81.8308538939438");
const mapUrl = `https://www.google.com/maps/search/?api=1&query=${coordinates}`;
const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${coordinates}`;
const embedUrl = `https://maps.google.com/maps?q=${coordinates}&z=17&output=embed`;

export function OfficeMap({ officeName }: { officeName: string }) {
  const message = `${officeName} — ${address}`;
  const shareLinks = [
    {
      label: "WhatsApp",
      href: `https://wa.me/?text=${encodeURIComponent(`${message}\n${mapUrl}`)}`,
    },
    {
      label: "Telegram",
      href: `https://t.me/share/url?url=${encodeURIComponent(mapUrl)}&text=${encodeURIComponent(message)}`,
    },
    {
      label: "X",
      href: `https://twitter.com/intent/tweet?url=${encodeURIComponent(mapUrl)}&text=${encodeURIComponent(message)}`,
    },
  ];

  return (
    <section
      aria-labelledby="prayagraj-office-heading"
      className="min-w-0 rounded-xl border bg-background lg:col-span-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div>
          <h2 id="prayagraj-office-heading" className="font-serif text-2xl text-ink sm:text-3xl">
            VES Headquarters
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{address}</p>
        </div>
        <Button asChild variant="gold">
          <a href={directionsUrl} target="_blank" rel="noreferrer">
            <Navigation aria-hidden="true" />
            Get directions
          </a>
        </Button>
      </div>

      <iframe
        title={`Map of ${officeName} at Sangam Palace`}
        src={embedUrl}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        className="block h-72 w-full border-y bg-muted sm:h-96"
      />

      <div className="flex flex-wrap items-center gap-2 p-5 sm:p-6">
        <p className="mr-2 text-sm font-medium text-ink">Share map</p>
        {shareLinks.map(({ label, href }) => (
          <Button asChild key={label} variant="outline" size="sm">
            <a href={href} target="_blank" rel="noreferrer" aria-label={`Share map on ${label}`}>
              {label}
            </a>
          </Button>
        ))}
        <CopyButton
          value={mapUrl}
          label="Copy map link"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        />
      </div>
    </section>
  );
}
