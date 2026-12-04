export type Run = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  href?: string;
};

export type RichText = string | (string | Run)[];

export type LegalItem = {
  label: string;
  text: RichText;
  items?: LegalItem[];
};

export type LegalBlock =
  | { type: "p"; text: RichText }
  | { type: "list"; items: LegalItem[] }
  | { type: "contact"; rows: { term: string; lines: RichText[] }[] };

export type LegalClause = {
  number: string;
  title: string;
  blocks?: LegalBlock[];
  clauses?: LegalClause[];
};

export type LegalDocument = {
  title: string;
  party: string;
  date?: string;
  clauses: LegalClause[];
};

export function clauseId(number: string) {
  return `clause-${number.replaceAll(".", "-")}`;
}

const DATE = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function documentDate(date: string) {
  return DATE.format(new Date(`${date}T00:00:00Z`));
}
