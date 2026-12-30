import type { ExperienceConfig } from "./experience-data.config";

/**
 * Systems that belong to an employer and stay behind its login. Words only, and
 * general ones: no pictures, no internal names or addresses, nothing about how
 * they are protected. Say "team" where it was a team. A figure only when it was
 * really measured, with where and when.
 */
export interface PrivateWork {
  company: ExperienceConfig["id"];
  name: string;
  /** What it is for, and who sits in front of it. */
  purpose: string;
  part: string;
  /** What the people who use it notice. */
  screens?: string;
  measured?: { note: string; rows: readonly { what: string; before: string; after: string }[] };
}

export const PRIVATE_WORK: readonly PrivateWork[] = [
  {
    company: "mlhuillier",
    name: "Loan system",
    purpose: "The life of a loan, from application and approval to release, payments and closing. Used by company staff.",
    part: "Lead developer. I design and build it full stack with the team, in a revamp of everything, frontend and backend. I also handle the admin view pages for loan transactions.",
    screens: "The new screens carry less clutter: one shared set of buttons, tables, cards and dialogs, loan details in clear groups with the key amounts on top, and dates shown as steps.",
    measured: {
      note: "Response times before and after tuning the new version, measured in development, November 2026.",
      rows: [
        { what: "Loans list", before: "1.2 to 1.5 s", after: "0.5 to 0.7 s" },
        { what: "Operations dashboard", before: "1.3 to 1.4 s", after: "0.5 s" },
        { what: "Main dashboard", before: "0.9 s", after: "0.35 s" },
      ],
    },
  },
  {
    company: "mlhuillier",
    name: "Website content system",
    purpose: "The CMS behind the posts on mlhuillier.com: news, events, blog and promos.",
    part: "Responsible for it. Before the current website, I was the one optimizing the pages of the old one.",
  },
  {
    company: "accenture",
    name: "Tax services",
    purpose: "Digital tax services for a client, carried from requirements to deployment.",
    part: "C# and ASP.NET Core services with Angular screens, shipped in containers.",
  },
  {
    company: "dna-micro",
    name: "Shared component framework",
    purpose: "The base every DNA Micro product was built on, branded per project.",
    part: "Core components, advanced form fields and the Storybook library.",
  },
  {
    company: "prince-retail",
    name: "Application and marketing tools",
    purpose: "One system to manage the company's applications, and one for approvals between regional managers and headquarters.",
    part: "Web applications in C#, .NET Core and JavaScript.",
  },
];
