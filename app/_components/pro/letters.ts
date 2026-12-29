import { SITE } from '@/config/site.config';

/** What people usually write about, with a letter already started. */
export const LETTERS = [
  {
    id: 'project',
    label: 'A project',
    subject: 'A project to build',
    body: 'Hi Rob,\n\nI have a project in mind.\n\nWhat it should do:\nWho will use it:\nWhen it is needed:\n',
  },
  {
    id: 'role',
    label: 'A role',
    subject: 'A role you may like',
    body: 'Hi Rob,\n\nI have a role in mind and would like to talk.\n\nCompany:\nRole:\nOn site, hybrid or remote:\nA good time to call:\n',
  },
  { id: 'hello', label: 'Just a hello', subject: 'Hello Rob', body: 'Hi Rob,\n\n' },
] as const;

export type Letter = (typeof LETTERS)[number];

const query = (fields: Record<string, string>) =>
  Object.entries(fields)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');

/** Opens the visitor's own mail app. */
export const writeTo = ({ subject, body }: Pick<Letter, 'subject' | 'body'> = LETTERS[2]) =>
  `mailto:${SITE.email}?${query({ subject, body: body.replaceAll('\n', '\r\n') })}`;

/** The same letter in Gmail, for computers without a mail app. */
export const writeInGmail = ({ subject, body }: Letter) =>
  `https://mail.google.com/mail/?${query({ view: 'cm', fs: '1', to: SITE.email, su: subject, body })}`;
