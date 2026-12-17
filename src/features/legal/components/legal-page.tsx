import { Fragment, type ReactNode } from "react";

import {
  clauseId,
  documentDate,
  type LegalBlock,
  type LegalClause,
  type LegalDocument,
  type LegalItem,
  type RichText,
} from "../data/legal";

const LINK = "font-bold wrap-anywhere text-info-500 hover:underline";

export function LegalPage({ doc }: { doc: LegalDocument }) {
  return (
    <div className="mx-auto w-full px-4 pt-[17px] pb-[63px] lg:max-w-[572px] lg:pt-6 lg:pr-0 lg:pb-20 lg:pl-[2px]">
      <article className="flex flex-col gap-8 text-body-16 text-secondary-500">
        <header className="flex flex-col gap-2 lg:gap-4">
          <h1 className="text-h4-24 text-secondary-900 lg:text-display-32">
            {doc.title}
          </h1>
          <div className="flex flex-col gap-1">
            <p className="font-bold text-secondary-900">{doc.party}</p>
            {doc.date && (
              <p className="text-body-14 text-text-muted">
                Last updated{" "}
                <time dateTime={doc.date}>{documentDate(doc.date)}</time>
              </p>
            )}
          </div>
        </header>
        {doc.clauses.map((clause) => (
          <Clause key={clause.number} clause={clause} />
        ))}
      </article>
    </div>
  );
}

function Clause({ clause, sub }: { clause: LegalClause; sub?: boolean }) {
  const Heading = sub ? "h3" : "h2";
  return (
    <section className={sub ? "flex flex-col gap-3" : "flex flex-col gap-4"}>
      <Heading
        id={clauseId(clause.number)}
        className={
          sub
            ? "scroll-mt-24 text-body-16-bold text-secondary-900"
            : "scroll-mt-24 text-title-20 text-secondary-900"
        }
      >
        {sub ? clause.number : `${clause.number}.`} {clause.title}
      </Heading>
      {clause.blocks?.map((block, i) => (
        <Block key={i} block={block} />
      ))}
      {clause.clauses?.map((child) => (
        <Clause key={child.number} clause={child} sub />
      ))}
    </section>
  );
}

function Block({ block }: { block: LegalBlock }) {
  if (block.type === "p") {
    return (
      <p>
        <Rich text={block.text} />
      </p>
    );
  }
  if (block.type === "list") return <Items items={block.items} />;
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
      {block.rows.map((row, i) => (
        <Fragment key={i}>
          <dt className="font-bold text-secondary-900">{row.term}</dt>
          <dd>
            {row.lines.map((line, j) => (
              <span key={j} className="block">
                <Rich text={line} />
              </span>
            ))}
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

function Items({ items }: { items: LegalItem[] }) {
  return (
    <ol className="flex flex-col gap-2">
      {items.map((item) => (
        <li key={item.label} className="flex gap-2">
          <span className="w-9 shrink-0">{item.label}</span>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <span>
              <Rich text={item.text} />
            </span>
            {item.items && <Items items={item.items} />}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Rich({ text }: { text: RichText }) {
  if (typeof text === "string") return text;
  return text.map((run, i) => {
    if (typeof run === "string") return run;
    let node: ReactNode = run.text;
    if (run.italic) node = <em>{node}</em>;
    if (run.bold) node = <strong className="font-bold">{node}</strong>;
    if (run.href?.startsWith("https:")) {
      return (
        <a
          key={i}
          href={run.href}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK}
        >
          {node}
        </a>
      );
    }
    if (run.href) {
      return (
        <a key={i} href={run.href} className={LINK}>
          {node}
        </a>
      );
    }
    return <Fragment key={i}>{node}</Fragment>;
  });
}
