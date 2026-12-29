import type { Metadata } from "next";

export const SITE = {
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://robwilsoncaldosa.vercel.app",
  name: "Rob Caldosa",
  /** Beside the menu on both sides of the site, with his mother's family name. */
  mark: "Rob Abejo Caldosa",
  /** In full, as shown on both sides of the site. */
  legalName: "Rob Wilson Abejo Caldosa",
  role: "Senior Software Developer",
  title: "Rob Caldosa, Senior Software Developer in Cebu",
  description:
    "Senior full-stack developer in Cebu building financial software with React, Next.js, Node.js, .NET and Google Cloud. Works daily with Claude Code and Codex, and reviews everything that ships. Google Cloud certified Generative AI Leader.",
  email: "robwilsoncaldoza@gmail.com",
  github: "https://github.com/robwilsoncaldosa",
  linkedin: "https://www.linkedin.com/in/rob-wilson-caldosa-25a6292b1/",
  facebook: "https://www.facebook.com/robwilson.caldoza",
  resume: "/resume.pdf",
} as const;

export const NAV = [
  { id: "experience", label: "Experience" },
  { id: "work", label: "Work" },
  { id: "skills", label: "Skills" },
  { id: "approach", label: "AI" },
  { id: "certificates", label: "Certificates" },
  { id: "contact", label: "Contact" },
] as const;

/** Metadata for the inner pages. A page's `openGraph` replaces the root one, so it has to be complete. */
export function pageMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  const shared = { title: `${title} | ${SITE.name}`, description, images: ["/opengraph-image.png"] };
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE.name, url: path, ...shared },
    twitter: { card: "summary_large_image", ...shared },
  };
}
