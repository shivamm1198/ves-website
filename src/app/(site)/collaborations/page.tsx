import type { Metadata } from "next";

import { PageHero } from "@/components/page-hero";
import { Photo } from "@/components/photo";
import { getContent } from "@/lib/content/queries";
import { mediaUrl } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Collaborations" };

export default async function CollaborationsPage() {
  const { collaborations, site } = await getContent();

  return (
    <>
      <PageHero
        eyebrow=""
        title="Collaborations"
        description={`Meet the companies working with ${site.name}.`}
      />
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        {collaborations.length > 0 ? (
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {collaborations.map(({ name, logo, description }, index) => (
              <li key={`${name}-${index}`} className="rounded-xl border bg-white p-6 sm:p-8">
                <div className="relative h-20 w-full">
                  <Photo
                    src={mediaUrl(logo)}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 320px, (min-width: 640px) 42vw, 85vw"
                    className="bg-transparent object-contain object-left"
                  />
                </div>
                <h2 className="mt-6 border-t pt-5 text-2xl font-semibold text-ink">{name}</h2>
                <p className="mt-2 whitespace-pre-line leading-relaxed text-muted-foreground">
                  {description}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No collaborations have been listed yet.</p>
        )}
      </div>
    </>
  );
}
