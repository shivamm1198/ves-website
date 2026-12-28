"use client";

import * as React from "react";
import { Courier_Prime } from "next/font/google";
import { ArrowLeft, FileDown, ImageDown, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { issueCertificate } from "@/lib/certificate/actions";
import { cleanSignature, drawCertificate, loadImage } from "@/lib/certificate/draw";
import { certificateText, type CertificateMember } from "@/lib/certificate/layout";
import { jpegToPdf } from "@/lib/certificate/pdf";
import { memberCategories, memberIdPrefix, type MemberCategory } from "@/lib/content/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const typewriter = Courier_Prime({ weight: "700", subsets: ["latin", "latin-ext"] });

type Issued = { member: CertificateMember; template: string };

/*
 * next/font lists a "… Fallback" face after each web font, pointing at Arial or
 * Times New Roman. Android has neither, and document.fonts.load() fails if any
 * face it is asked for fails. So only the web font itself is named.
 */
const webFont = (list: string) => list.split(",")[0].trim();

export function CertificateIssuer() {
  const [issued, setIssued] = React.useState<Issued | null>(null);
  return issued ? (
    <CertificateEditor {...issued} onClose={() => setIssued(null)} />
  ) : (
    <SignInForm onIssued={setIssued} />
  );
}

function SignInForm({ onIssued }: { onIssued: (issued: Issued) => void }) {
  const [category, setCategory] = React.useState<MemberCategory>("advocate");
  const [memberCode, setMemberCode] = React.useState("");
  const [birth, setBirth] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const res = await issueCertificate({
          category,
          member_code: memberCode,
          date_of_birth: birth,
        });
        if (res.ok) onIssued(res);
        else setError(res.error);
      } catch {
        setError("Something went wrong. Check your connection and try again.");
      }
    });
  };

  return (
    <form
      onSubmit={onSubmit}
      className="mx-auto grid max-w-md gap-5 rounded-xl border bg-white p-6 sm:p-8"
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium">I am</legend>
        <div className="grid grid-cols-2 gap-2">
          {memberCategories.map((c) => (
            <label
              key={c}
              className={cn(
                "flex cursor-pointer items-center justify-center gap-2 rounded-md border px-3 py-2.5 text-sm font-medium capitalize",
                category === c ? "border-ink bg-ink text-white" : "bg-white text-ink",
              )}
            >
              <input
                type="radio"
                name="category"
                value={c}
                checked={category === c}
                onChange={() => setCategory(c)}
                className="sr-only"
              />
              {c === "advocate" ? "An Advocate" : "A Student"}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-2">
        <Label htmlFor="certificate-id">VES ID</Label>
        <Input
          id="certificate-id"
          value={memberCode}
          onChange={(e) => setMemberCode(e.target.value.toUpperCase())}
          placeholder={`${memberIdPrefix[category]}/0001/2026`}
          required
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="h-11 font-mono"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="certificate-birth">Date of birth</Label>
        <Input
          id="certificate-birth"
          type="date"
          value={birth}
          onChange={(e) => setBirth(e.target.value)}
          required
          className="h-11"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {pending ? "Checking…" : "Get my certificate"}
      </Button>
    </form>
  );
}

const readUpload = async (file: File) => {
  if (file.size > 15 * 1024 * 1024) throw new Error("That image is too large (15 MB max).");
  const url = URL.createObjectURL(file);
  try {
    return await loadImage(url);
  } catch {
    throw new Error("Could not read that image. Use a JPG or PNG file.");
  } finally {
    URL.revokeObjectURL(url);
  }
};

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not create the file."))),
      type,
      quality,
    ),
  );

export function CertificateEditor({ member, template, onClose }: Issued & { onClose: () => void }) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const [photo, setPhoto] = React.useState<HTMLImageElement | null>(null);
  const [signature, setSignature] = React.useState<HTMLCanvasElement | null>(null);
  const [drawn, setDrawn] = React.useState(false);
  const [busy, setBusy] = React.useState<"pdf" | "png" | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let stale = false;
    (async () => {
      // Hindi names fall back to the site's Devanagari font.
      const deva = getComputedStyle(document.documentElement).getPropertyValue("--font-deva");
      const font = [webFont(typewriter.style.fontFamily), webFont(deva), "serif"]
        .filter(Boolean)
        .join(", ");
      const [image] = await Promise.all([
        loadImage(template),
        // A font that can't be downloaded mustn't stop the certificate being drawn.
        document.fonts
          .load(`700 56px ${font}`, Object.values(certificateText(member)).join(""))
          .catch(() => []),
      ]);
      if (stale || !canvas.current) return;
      drawCertificate(canvas.current, { template: image, member, photo, signature, font });
      setDrawn(true);
    })().catch((e) => {
      console.error("[certificate] Could not draw:", e);
      setError("Could not prepare the certificate. Please reload the page.");
    });
    return () => {
      stale = true;
    };
  }, [member, template, photo, signature]);

  const choosePhoto = async (file: File) => {
    setError(null);
    try {
      setPhoto(await readUpload(file));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const chooseSignature = async (file: File) => {
    setError(null);
    try {
      const cleaned = cleanSignature(await readUpload(file));
      if (!cleaned) throw new Error("No signature found. Sign in dark ink on white paper.");
      setSignature(cleaned);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const download = async (kind: "pdf" | "png") => {
    const source = canvas.current;
    if (!source) return;
    setBusy(kind);
    setError(null);
    try {
      let blob: Blob;
      if (kind === "png") blob = await toBlob(source, "image/png");
      else {
        const jpeg = await toBlob(source, "image/jpeg", 0.95);
        blob = jpegToPdf(new Uint8Array(await jpeg.arrayBuffer()), source.width, source.height);
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `VES-certificate-${member.member_code.replace(/\//g, "-")}.${kind}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const ready = drawn && photo && signature;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Membership certificate of ${member.name}, ${member.member_code}`}
        className="aspect-[2480/3507] w-full rounded-lg border bg-paper shadow-sm"
      />
      <div className="grid gap-5 rounded-xl border bg-white p-5 lg:sticky lg:top-28">
        <Upload
          id="certificate-photo"
          label="Your photo"
          hint="A passport-style photo, facing the camera."
          done={Boolean(photo)}
          onFile={choosePhoto}
        />
        <Upload
          id="certificate-signature"
          label="Your signature"
          hint="Sign in dark ink on white paper and take a close photo."
          done={Boolean(signature)}
          onFile={chooseSignature}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="grid gap-2 border-t pt-5">
          <Button onClick={() => download("pdf")} disabled={!ready || busy !== null}>
            {busy === "pdf" ? <Loader2 className="animate-spin" /> : <FileDown />} Download PDF
          </Button>
          <Button
            variant="outline"
            onClick={() => download("png")}
            disabled={!ready || busy !== null}
          >
            {busy === "png" ? <Loader2 className="animate-spin" /> : <ImageDown />} Download PNG
          </Button>
          {!ready && (
            <p className="text-xs text-muted-foreground">
              Add your photo and signature to download.
            </p>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Is a detail wrong? Ask the VES office to correct your record. Your photo and signature
          stay on your device.
        </p>
        <Button variant="ghost" size="sm" onClick={onClose}>
          <ArrowLeft /> Done
        </Button>
      </div>
    </div>
  );
}

function Upload({
  id,
  label,
  hint,
  done,
  onFile,
}: {
  id: string;
  label: string;
  hint: string;
  done: boolean;
  onFile: (file: File) => void;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>
        {label}
        {done && <span className="font-normal text-muted-foreground"> · added</span>}
      </Label>
      <Input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
        className="cursor-pointer"
      />
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}
