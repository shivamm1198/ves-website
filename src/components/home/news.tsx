import { ArrowUpRight } from "lucide-react";

import type { SectionText, SiteContent } from "@/lib/content/schema";
import { Stagger, StaggerItem } from "@/components/motion";
import { SectionHeading } from "@/components/section-heading";
import { SmartLink } from "@/components/smart-link";
import { Button } from "@/components/ui/button";

export function NewsSection({
  news,
  text,
}: {
  news: SiteContent["news"];
  text: Pick<SectionText, "newsEyebrow" | "newsTitle" | "newsDescription">;
}) {
  if (news.length === 0) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8 lg:py-32">
      <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <SectionHeading
            eyebrow={text.newsEyebrow}
            title={text.newsTitle}
            description={text.newsDescription}
          />
        </div>
        <Stagger className="flex flex-col border-t">
          {news.map((n) => (
            <StaggerItem key={n.title}>
              <article className="grid gap-3 border-b py-7 sm:grid-cols-[8.5rem_1fr] sm:gap-6">
                <div className="flex gap-3 text-xs sm:flex-col sm:gap-1.5">
                  <time className="font-medium text-ink">{n.date}</time>
                  <span className="tracking-[0.15em] text-gold-dark uppercase">{n.category}</span>
                </div>
                <div>
                  <h3 className="text-2xl leading-tight font-semibold text-ink">{n.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{n.text}</p>
                  {n.url && (
                    <Button asChild variant="outline" size="sm" className="mt-4">
                      <SmartLink href={n.url}>
                        {n.buttonLabel || "Read more"}
                        <span className="sr-only">: {n.title}</span>
                        <ArrowUpRight />
                      </SmartLink>
                    </Button>
                  )}
                </div>
              </article>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
