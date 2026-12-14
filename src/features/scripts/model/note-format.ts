export type NoteMark = "**" | "_" | "__";

export type NoteSpan = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
};

type Style = Omit<NoteSpan, "text">;

const PATTERNS: { mark: NoteMark; style: keyof Style; re: RegExp }[] = [
  { mark: "**", style: "bold", re: /\*\*(?=\S)(.+?)(?<=\S)\*\*/ },
  {
    mark: "__",
    style: "underline",
    re: /(?<![\w_])__(?=[^\s_])(.+?)(?<=[^\s_])__(?![\w_])/,
  },
  {
    mark: "_",
    style: "italic",
    re: /(?<![\w_])_(?=[^\s_])(.+?)(?<=[^\s_])_(?![\w_])/,
  },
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

export function toggleMark(
  text: string,
  start: number,
  end: number,
  mark: NoteMark,
) {
  const size = mark.length;
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;

  if (start === end) {
    return {
      value: text.slice(0, start) + mark + mark + text.slice(end),
      start: start + size,
      end: start + size,
    };
  }

  const before = text.slice(start - size, start);
  const after = text.slice(end, end + size);
  const wrapped =
    before === mark &&
    after === mark &&
    (mark !== "_" || (text[start - 2] !== "_" && text[end + 1] !== "_"));
  if (wrapped) {
    return {
      value:
        text.slice(0, start - size) +
        text.slice(start, end) +
        text.slice(end + size),
      start: start - size,
      end: end - size,
    };
  }

  const selected = text
    .slice(start, end)
    .split("\n")
    .map((line) => {
      const bare = line.trim();
      if (!bare) return line;
      const lead = line.slice(0, line.indexOf(bare));
      return lead + mark + bare + mark + line.slice(lead.length + bare.length);
    })
    .join("\n");
  return {
    value: text.slice(0, start) + selected + text.slice(end),
    start,
    end: start + selected.length,
  };
}
