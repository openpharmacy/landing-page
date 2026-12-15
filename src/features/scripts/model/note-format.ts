export type NoteSpan = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
};

type Style = Omit<NoteSpan, "text">;

const PATTERNS: { style: keyof Style; re: RegExp }[] = [
  { style: "bold", re: /\*\*(?=\S)(.+?)(?<=\S)\*\*/ },
  { style: "underline", re: /(?<![\w_])__(?=\S)(.+?)(?<=\S)__(?![\w_])/ },
  { style: "italic", re: /(?<![\w_])_(?=[^\s_])(.+?)(?<=[^\s_])_(?![\w_])/ },
];

export function noteSpans(line: string, style: Style = {}): NoteSpan[] {
  let first: {
    index: number;
    length: number;
    inner: string;
    style: keyof Style;
  } | null = null;
  for (const { style: key, re } of PATTERNS) {
    const found = re.exec(line);
    if (found && (!first || found.index < first.index)) {
      first = {
        index: found.index,
        length: found[0].length,
        inner: found[1],
        style: key,
      };
    }
  }
  if (!first) return line ? [{ text: line, ...style }] : [];
  return [
    ...(first.index > 0
      ? [{ text: line.slice(0, first.index), ...style }]
      : []),
    ...noteSpans(first.inner, { ...style, [first.style]: true }),
    ...noteSpans(line.slice(first.index + first.length), style),
  ];
}

const LIST_MARK = /^(?:•|\d+\.)\s+/;

export function plainMarker(spans: NoteSpan[]): NoteSpan[] {
  let left = LIST_MARK.exec(spans.map((s) => s.text).join(""))?.[0].length;
  if (!left) return spans;
  const out: NoteSpan[] = [];
  for (const span of spans) {
    if (left <= 0) {
      out.push(span);
      continue;
    }
    const head = span.text.slice(0, left);
    const rest = span.text.slice(head.length);
    left -= head.length;
    const last = out[out.length - 1];
    if (last && same(last, {})) last.text += head;
    else out.push({ text: head });
    if (rest) out.push({ ...span, text: rest });
  }
  return out;
}

export const lineSpans = (line: string) => plainMarker(noteSpans(line));

const same = (a: Style, b: Style) =>
  !a.bold === !b.bold &&
  !a.italic === !b.italic &&
  !a.underline === !b.underline;

export function noteText(spans: NoteSpan[]): string {
  const lines: NoteSpan[][] = [[]];
  for (const span of spans) {
    span.text.split("\n").forEach((part, i) => {
      if (i > 0) lines.push([]);
      if (!part) return;
      const line = lines[lines.length - 1];
      const last = line[line.length - 1];
      if (last && same(last, span)) last.text += part;
      else line.push({ ...span, text: part });
    });
  }
  return lines
    .map(plainMarker)
    .map((line) =>
      line
        .map((span, i) => {
          const words = span.text.trim();
          const lead = span.text.slice(0, span.text.indexOf(words));
          const tail = span.text.slice(lead.length + words.length);
          const prev = line[i - 1];
          const next = line[i + 1];
          const glued =
            (!lead &&
              !!prev &&
              (/[\w_]$/.test(prev.text) ||
                !!(prev.italic || prev.underline))) ||
            (!tail &&
              !!next &&
              (/^[\w_]/.test(next.text) || !!(next.italic || next.underline)));
          const open =
            (span.bold ? "**" : "") +
            (span.underline && !glued ? "__" : "") +
            (span.italic && !glued ? "_" : "");
          if (!open || !words) return span.text;
          const close = open.split("").reverse().join("");
          return lead + open + words + close + tail;
        })
        .join(""),
    )
    .join("\n")
    .replace(/\s+$/, "");
}

const BLOCKS = new Set(["DIV", "P", "LI"]);

export function editorSpans(root: HTMLElement): NoteSpan[] {
  const out: NoteSpan[] = [];
  const endsLine = () => {
    const last = out[out.length - 1];
    return !last || last.text.endsWith("\n");
  };
  const walk = (node: Node, style: Style) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? "").replace(/\u00a0/g, " ");
      if (text) out.push({ text, ...style });
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node.tagName === "BR") {
      let at: Node = node;
      while (
        !at.nextSibling &&
        at.parentElement &&
        at.parentElement !== root &&
        !BLOCKS.has(at.parentElement.tagName)
      )
        at = at.parentElement;
      const parent = at.parentElement;
      if (
        parent !== root &&
        BLOCKS.has(parent?.tagName ?? "") &&
        !at.nextSibling
      )
        return;
      out.push({ text: "\n" });
      return;
    }
    const css = node.style;
    const next: Style = {
      ...style,
      ...((node.tagName === "B" ||
        node.tagName === "STRONG" ||
        Number(css.fontWeight) >= 600 ||
        css.fontWeight === "bold") && { bold: true }),
      ...((node.tagName === "I" ||
        node.tagName === "EM" ||
        css.fontStyle === "italic") && { italic: true }),
      ...((node.tagName === "U" ||
        css.textDecorationLine.includes("underline") ||
        css.textDecoration.includes("underline")) && { underline: true }),
    };
    const block = BLOCKS.has(node.tagName);
    if (block && !endsLine()) out.push({ text: "\n" });
    node.childNodes.forEach((child) => walk(child, next));
    if (block) out.push({ text: "\n" });
  };
  root.childNodes.forEach((child) => walk(child, {}));
  return out;
}

export function fillEditor(root: HTMLElement, note: string) {
  root.replaceChildren();
  if (!note) return;
  for (const line of note.split("\n")) {
    const row = document.createElement("div");
    const spans = lineSpans(line);
    if (!spans.length) row.append(document.createElement("br"));
    for (const span of spans) {
      let node: Node = document.createTextNode(span.text);
      if (span.italic) node = wrap("i", node);
      if (span.underline) node = wrap("u", node);
      if (span.bold) node = wrap("b", node);
      row.append(node);
    }
    root.append(row);
  }
}

function wrap(tag: string, child: Node) {
  const el = document.createElement(tag);
  el.append(child);
  return el;
}
