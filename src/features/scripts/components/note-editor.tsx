"use client";

import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";

import { cn } from "@/lib/utils";

import { editorSpans, fillEditor, noteText } from "../model/note-format";

const NOTES_ICON = "/icons/scripts/notes";

const FORMATS = [
  ["bold", "Bold"],
  ["italic", "Italic"],
  ["underline", "Underline"],
] as const;

const LIST_MARK = /^(•|\d+\.)\s+/;

function markOf(row: Element | undefined) {
  const text = (row?.textContent ?? "").replace(/\u00a0/g, " ");
  return LIST_MARK.exec(text)?.[1] ?? null;
}

function caretLineText(root: HTMLElement) {
  const selection = window.getSelection();
  const node = selection?.rangeCount ? selection.anchorNode : null;
  if (!node || !root.contains(node) || node === root) return "";
  let top: Node = node;
  while (top.parentNode && top.parentNode !== root) top = top.parentNode;
  if (top instanceof HTMLElement && top.tagName === "DIV") {
    return top.textContent ?? "";
  }
  let text = "";
  for (let n: Node | null = top; n; n = n.previousSibling) {
    if (n instanceof HTMLElement && n.tagName === "DIV") break;
    text = (n.textContent ?? "") + text;
  }
  return text;
}

const firstText = (row: Element) =>
  document
    .createTreeWalker(row, NodeFilter.SHOW_TEXT)
    .nextNode() as Text | null;

function editorRows(root: HTMLElement) {
  const selection = window.getSelection();
  const live =
    selection?.rangeCount && root.contains(selection.anchorNode)
      ? selection.getRangeAt(0)
      : null;
  const saved = live && {
    start: [live.startContainer, live.startOffset] as const,
    end: [live.endContainer, live.endOffset] as const,
  };
  let loose: Node[] = [];
  const flush = (before: Node | null) => {
    if (!loose.length) return;
    const row = document.createElement("div");
    root.insertBefore(row, before);
    row.append(...loose);
    loose = [];
  };
  for (const node of [...root.childNodes]) {
    if (node instanceof HTMLElement && node.tagName === "DIV") flush(node);
    else loose.push(node);
  }
  flush(null);
  if (!root.childNodes.length) root.append(document.createElement("div"));
  let range: Range | null = null;
  if (saved) {
    range = document.createRange();
    range.setStart(...saved.start);
    range.setEnd(...saved.end);
  }
  return { rows: [...root.children] as HTMLElement[], range, selection };
}

function lineGroups(root: HTMLElement) {
  const lines: { parent: Node; nodes: Node[] }[] = [];
  let loose: Node[] = [];
  for (const node of root.childNodes) {
    if (node instanceof HTMLElement && node.tagName === "DIV") {
      if (loose.length) lines.push({ parent: root, nodes: loose });
      loose = [];
      lines.push({ parent: node, nodes: [...node.childNodes] });
    } else loose.push(node);
  }
  if (loose.length) lines.push({ parent: root, nodes: loose });
  return lines;
}

function textsOf(nodes: Node[]) {
  const texts: Text[] = [];
  for (const node of nodes) {
    if (node instanceof Text) texts.push(node);
    else {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      for (let t = walker.nextNode(); t; t = walker.nextNode())
        texts.push(t as Text);
    }
  }
  return texts;
}

function offsetOf(root: HTMLElement, node: Node, offset: number) {
  const before = document.createRange();
  before.selectNodeContents(root);
  before.setEnd(node, offset);
  return before.toString().length;
}

function pointIn(
  root: HTMLElement,
  offset: number,
  forward: boolean,
): [Node, number] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let seen = 0;
  let last: Text | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = (node as Text).length;
    if (forward ? offset < seen + length : offset <= seen + length)
      return [node, offset - seen];
    seen += length;
    last = node as Text;
  }
  return last ? [last, last.length] : [root, root.childNodes.length];
}

function plainMarkers(root: HTMLElement) {
  type Point =
    | { text: Text; offset: number }
    | { parent: Node; before: Node | null };
  const selection = window.getSelection();
  const live =
    selection?.rangeCount && root.contains(selection.anchorNode)
      ? selection.getRangeAt(0)
      : null;
  const point = (node: Node, offset: number): Point =>
    node instanceof Text
      ? { text: node, offset }
      : { parent: node, before: node.childNodes[offset] ?? null };
  const points = live
    ? [
        point(live.startContainer, live.startOffset),
        point(live.endContainer, live.endOffset),
      ]
    : [];
  let moved = false;

  for (const { parent, nodes } of lineGroups(root)) {
    const texts = textsOf(nodes);
    let left =
      LIST_MARK.exec(texts.map((t) => t.data).join(""))?.[0].length ?? 0;
    if (!left) continue;
    const inMarker: Text[] = [];
    for (let i = 0, seen = 0; seen < left; i++) {
      inMarker.push(texts[i]);
      seen += texts[i].data.length;
    }
    if (inMarker.every((t) => t.parentNode === parent)) continue;
    moved = true;
    const marker = document.createTextNode("");
    parent.insertBefore(marker, nodes[0]);
    for (const t of inMarker) {
      const take = Math.min(left, t.data.length);
      for (const p of points) {
        if (!("text" in p) || p.text !== t) continue;
        if (p.offset >= take) p.offset -= take;
        else
          Object.assign(p, { text: marker, offset: marker.length + p.offset });
      }
      marker.appendData(t.data.slice(0, take));
      t.deleteData(0, take);
      left -= take;
      if (t.data) continue;
      let gone: Node = t;
      while (
        gone.parentNode &&
        gone.parentNode !== parent &&
        gone.parentNode.childNodes.length === 1
      )
        gone = gone.parentNode;
      points.forEach((p, i) => {
        const inside = "text" in p ? p.text : p.parent;
        if (gone.contains(inside))
          points[i] = { text: marker, offset: marker.length };
        else if (!("text" in p) && p.before === gone)
          points[i] = { parent: p.parent, before: gone.nextSibling };
      });
      gone.parentNode?.removeChild(gone);
    }
  }

  if (!moved || !live || !selection) return;
  const range = document.createRange();
  const set = (p: Point, edge: "setStart" | "setEnd") => {
    if ("text" in p) range[edge](p.text, Math.min(p.offset, p.text.length));
    else
      range[edge](
        p.parent,
        p.before
          ? [...p.parent.childNodes].indexOf(p.before as ChildNode)
          : p.parent.childNodes.length,
      );
  };
  set(points[0], "setStart");
  set(points[1], "setEnd");
  selection.removeAllRanges();
  selection.addRange(range);
}

const STOPS = /[.,;:!?]/;

function pointAt(row: HTMLElement, offset: number): [Node, number] {
  const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  let seen = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (offset <= seen + length) return [node, offset - seen];
    seen += length;
  }
  return [row, row.childNodes.length];
}

function selectAroundCaret(root: HTMLElement): boolean {
  const { rows, range, selection } = editorRows(root);
  if (!range || !selection) return false;
  const restore = () => {
    selection.removeAllRanges();
    selection.addRange(range);
  };
  const row = range.collapsed
    ? rows.find((r) => r.contains(range.startContainer))
    : undefined;
  if (!row) {
    restore();
    return false;
  }
  const before = document.createRange();
  before.selectNodeContents(row);
  before.setEnd(range.startContainer, range.startOffset);
  const text = (row.textContent ?? "").replace(/\u00a0/g, " ");
  const first = LIST_MARK.exec(text)?.[0].length ?? 0;
  const around = (caret: number) => {
    let start = caret;
    while (start > first && !STOPS.test(text[start - 1])) start--;
    let end = caret;
    while (end < text.length && !STOPS.test(text[end])) end++;
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    return [start, end] as const;
  };
  const caret = Math.max(before.toString().length, first);
  let [start, end] = around(caret);
  if (start === end && caret > first && STOPS.test(text[caret - 1])) {
    [start, end] = around(caret - 1);
  }
  if (start === end) {
    restore();
    return false;
  }
  const words = document.createRange();
  words.setStart(...pointAt(row, start));
  words.setEnd(...pointAt(row, end));
  selection.removeAllRanges();
  selection.addRange(words);
  return true;
}

const FORMAT_TAGS = {
  bold: ["B", "STRONG"],
  italic: ["I", "EM"],
  underline: ["U"],
} as const;

function hasFormat(
  node: Node,
  command: keyof typeof FORMAT_TAGS,
  root: HTMLElement,
) {
  for (let el = node.parentElement; el && el !== root; el = el.parentElement) {
    if ((FORMAT_TAGS[command] as readonly string[]).includes(el.tagName))
      return true;
    const css = el.style;
    if (command === "bold" && Number(css.fontWeight) >= 600) return true;
    if (command === "italic" && css.fontStyle === "italic") return true;
    if (command === "underline" && css.textDecorationLine.includes("underline"))
      return true;
  }
  return false;
}

function selectionHas(
  root: HTMLElement,
  range: Range,
  command: keyof typeof FORMAT_TAGS,
): boolean | null {
  const from = offsetOf(root, range.startContainer, range.startOffset);
  const to = offsetOf(root, range.endContainer, range.endOffset);
  let at = 0;
  let any = false;
  for (const { nodes } of lineGroups(root)) {
    const texts = textsOf(nodes);
    const mark =
      LIST_MARK.exec(texts.map((t) => t.data).join(""))?.[0].length ?? 0;
    let lineAt = 0;
    for (const t of texts) {
      const start = Math.max(from - at, mark - lineAt, 0);
      const end = Math.min(to - at, t.length);
      if (start < end && t.data.slice(start, end).trim()) {
        if (!hasFormat(t, command, root)) return false;
        any = true;
      }
      at += t.length;
      lineAt += t.length;
    }
  }
  return any ? true : null;
}

const isOn = (command: string) =>
  document.queryCommandState?.(command) ?? false;

function ToolIcon({ name }: { name: string }) {
  const url = `url(${NOTES_ICON}/${name}.svg)`;
  return (
    <span
      aria-hidden
      className="size-6 bg-current"
      style={{
        maskImage: url,
        WebkitMaskImage: url,
        maskSize: "100% 100%",
        WebkitMaskSize: "100% 100%",
      }}
    />
  );
}

export function NoteEditor({
  id,
  labelledBy,
  initial,
  max,
  onChange,
}: {
  id: string;
  labelledBy: string;
  initial: string;
  max: number;
  onChange: (note: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [empty, setEmpty] = useState(!initial.trim());
  const listed = useRef(false);
  const [active, setActive] = useState({
    bold: false,
    italic: false,
    underline: false,
    bullets: false,
    numbers: false,
  });

  function syncActive() {
    const root = ref.current;
    const node = window.getSelection()?.anchorNode;
    if (!root || !node || !root.contains(node)) return;
    const mark = LIST_MARK.exec(
      caretLineText(root).replace(/\u00a0/g, " "),
    )?.[1];
    const range = window.getSelection()?.getRangeAt(0);
    const has = (command: keyof typeof FORMAT_TAGS) =>
      range && !range.collapsed
        ? (selectionHas(root, range, command) ?? isOn(command))
        : isOn(command);
    setActive({
      bold: has("bold"),
      italic: has("italic"),
      underline: has("underline"),
      bullets: mark === "•",
      numbers: !!mark && mark !== "•",
    });
  }
  const sync = useRef(syncActive);
  useEffect(() => {
    sync.current = syncActive;
  });
  useEffect(() => {
    const onChange = () => sync.current();
    document.addEventListener("selectionchange", onChange);
    return () => document.removeEventListener("selectionchange", onChange);
  }, []);

  useEffect(() => {
    if (ref.current) fillEditor(ref.current, initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    function guard(event: InputEvent) {
      if (!root) return;
      if (
        event.inputType.startsWith("insert") &&
        noteText(editorSpans(root)).length >= max
      )
        event.preventDefault();
      if (listed.current && event.inputType.startsWith("history"))
        event.preventDefault();
    }
    root.addEventListener("beforeinput", guard);
    return () => root.removeEventListener("beforeinput", guard);
  }, [max]);

  function changed() {
    const root = ref.current;
    if (!root) return;
    const note = noteText(editorSpans(root));
    setEmpty(!root.textContent && root.querySelectorAll("br").length < 2);
    onChange(note);
  }

  function format(command: (typeof FORMATS)[number][0]) {
    const root = ref.current;
    if (!root) return;
    if (document.activeElement !== root) root.focus();
    const selection = window.getSelection();
    const words = caretLineText(root)
      .replace(/\u00a0/g, " ")
      .replace(LIST_MARK, "")
      .trim();
    if (selection?.isCollapsed && words) selectAroundCaret(root);
    document.execCommand("styleWithCSS", false, "false");
    const live = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (!selection || !live || live.collapsed) {
      document.execCommand(command);
      setActive((on) => ({ ...on, [command]: isOn(command) }));
      changed();
      return;
    }
    const from = offsetOf(root, live.startContainer, live.startOffset);
    const to = offsetOf(root, live.endContainer, live.endOffset);
    const parts: [number, number][] = [];
    let at = 0;
    for (const { nodes } of lineGroups(root)) {
      const text = textsOf(nodes)
        .map((t) => t.data)
        .join("");
      const words = at + (LIST_MARK.exec(text)?.[0].length ?? 0);
      const start = Math.max(from, words);
      const end = Math.min(to, at + text.length);
      if (start < end) parts.push([start, end]);
      at += text.length;
    }
    const select = (start: number, end: number) => {
      const range = document.createRange();
      range.setStart(...pointIn(root, start, true));
      range.setEnd(...pointIn(root, end, false));
      selection.removeAllRanges();
      selection.addRange(range);
    };
    const turnOn = !(selectionHas(root, live, command) ?? isOn(command));
    for (const [start, end] of parts) {
      for (let tries = 0; tries < 2; tries++) {
        select(start, end);
        const range = selection.getRangeAt(0);
        if ((selectionHas(root, range, command) ?? turnOn) === turnOn) break;
        document.execCommand(command);
      }
    }
    select(from, to);
    setActive((on) => ({ ...on, [command]: turnOn }));
    changed();
  }

  function list(numbered: boolean) {
    const root = ref.current;
    if (!root) return;
    root.focus();
    listed.current = true;
    const { rows, range, selection } = editorRows(root);
    let picked = range ? rows.filter((row) => range.intersectsNode(row)) : [];
    if (!picked.length) {
      const at =
        range && rows.find((row) => row.contains(range.startContainer));
      picked = [at ?? rows[rows.length - 1]];
    }
    const isKind = (mark: string | null) =>
      !!mark && (mark === "•") !== numbered;
    const off = picked.every((row) => isKind(markOf(row)));
    const above = markOf(rows[rows.indexOf(picked[0]) - 1]);
    const start = numbered && above && above !== "•" ? Number(above) : 0;
    picked.forEach((row, i) => {
      const prefix = off ? "" : numbered ? `${start + i + 1}. ` : "• ";
      const first = firstText(row);
      if (!first) {
        row.replaceChildren(document.createTextNode(prefix));
        return;
      }
      first.data = prefix + first.data.replace(LIST_MARK, "").trimStart();
      if (!row.textContent) row.replaceChildren(document.createElement("br"));
    });
    const last = picked[picked.length - 1];
    if (last && selection) {
      const caret = document.createRange();
      caret.selectNodeContents(last);
      caret.collapse(false);
      selection.removeAllRanges();
      selection.addRange(caret);
    }
    plainMarkers(root);
    changed();
    syncActive();
  }

  function enter(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    )
      return;
    const root = ref.current;
    if (!root || !LIST_MARK.test(caretLineText(root).replace(/\u00a0/g, " ")))
      return;
    const { rows, range } = editorRows(root);
    const row = range && rows.find((r) => r.contains(range.startContainer));
    const mark = markOf(row ?? undefined);
    if (!row || !mark || !range) return;
    event.preventDefault();
    const before = document.createRange();
    before.selectNodeContents(row);
    before.setEnd(range.startContainer, range.startOffset);
    const markerLength = LIST_MARK.exec(row.textContent ?? "")?.[0].length ?? 0;
    if (before.toString().length < markerLength) {
      const empty = document.createElement("div");
      empty.append(document.createElement("br"));
      row.before(empty);
      const caret = document.createRange();
      caret.setStart(...pointAt(row, markerLength));
      caret.collapse(true);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(caret);
      listed.current = true;
      changed();
      return;
    }
    const text = (row.textContent ?? "").replace(/\u00a0/g, " ");
    if (!text.replace(LIST_MARK, "").trim()) {
      row.replaceChildren(document.createElement("br"));
      const caret = document.createRange();
      caret.setStart(row, 0);
      caret.collapse(true);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(caret);
      changed();
      return;
    }
    {
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand("insertParagraph");
    const marker = mark === "•" ? "• " : `${Number(mark) + 1}. `;
    const on = FORMATS.map(([command]) => command).filter(isOn);
    document.execCommand("insertText", false, marker);
    const selection = window.getSelection();
    const caret = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (
      on.length &&
      selection &&
      caret?.endContainer instanceof Text &&
      caret.endOffset >= marker.length
    ) {
      const text = caret.endContainer;
      const end = caret.endOffset;
      const markerRange = document.createRange();
      markerRange.setStart(text, end - marker.length);
      markerRange.setEnd(text, end);
      selection.removeAllRanges();
      selection.addRange(markerRange);
      document.execCommand("removeFormat");
      selection.collapseToEnd();
      on.forEach((command) => {
        if (!isOn(command)) document.execCommand(command);
      });
    }
    changed();
    syncActive();
  }

  function paste(event: ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    const root = ref.current;
    if (!root) return;
    const room = max - noteText(editorSpans(root)).length;
    if (room <= 0) return;
    const text = event.clipboardData.getData("text/plain").slice(0, room);
    document.execCommand("insertText", false, text);
  }

  return (
    <>
      <div className="relative min-h-0 w-full flex-1">
        {empty && (
          <span
            aria-hidden
            className="pointer-events-none absolute top-0 left-0 text-[#9EB6C9]"
          >
            Add a personal note about this medication...
          </span>
        )}
        <div
          ref={ref}
          id={id}
          role="textbox"
          aria-multiline="true"
          aria-labelledby={labelledBy}
          aria-placeholder="Add a personal note about this medication..."
          contentEditable
          suppressContentEditableWarning
          spellCheck
          onInput={changed}
          onKeyDown={enter}
          onPaste={paste}
          className="h-full w-full overflow-y-auto break-words whitespace-pre-wrap outline-none"
        />
      </div>
      <div className="flex h-6 shrink-0 items-center justify-between">
        {FORMATS.map(([command, label]) => (
          <button
            key={command}
            type="button"
            aria-label={label}
            aria-pressed={active[command]}
            className={cn(
              "flex rounded-[4px] transition-colors",
              active[command]
                ? "bg-info-500/15 text-info-500"
                : "text-secondary-500 hover:text-info-500",
            )}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => format(command)}
          >
            <ToolIcon name={command} />
          </button>
        ))}
        <button
          type="button"
          aria-label="Bulleted list"
          aria-pressed={active.bullets}
          className={cn(
            "flex rounded-[4px] transition-colors",
            active.bullets
              ? "bg-info-500/15 text-info-500"
              : "text-secondary-500 hover:text-info-500",
          )}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => list(false)}
        >
          <ToolIcon name="list" />
        </button>
        <button
          type="button"
          aria-label="Numbered list"
          aria-pressed={active.numbers}
          className={cn(
            "flex rounded-[4px] transition-colors",
            active.numbers
              ? "bg-info-500/15 text-info-500"
              : "text-secondary-500 hover:text-info-500",
          )}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => list(true)}
        >
          <ToolIcon name="list-ol" />
        </button>
      </div>
    </>
  );
}
