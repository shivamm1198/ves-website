import type { Metadata } from "next";

import { PageHero } from "@/components/page-hero";
import { CertificateIssuer } from "@/components/certificate/certificate-issuer";

export const metadata: Metadata = {
  title: "Get your certificate",
  description: "Members can download their VES membership certificate.",
  // Members are sent this link; it doesn't need to appear in search results.
  robots: { index: false },
};

export default function CertificateIssuePage() {
  return (
    <>
      <PageHero
        eyebrow="Membership"
        title="Your certificate"
        description="Enter your VES ID and date of birth to get your membership certificate."
      />
      <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <CertificateIssuer />
      </section>
    </>
  );
}
