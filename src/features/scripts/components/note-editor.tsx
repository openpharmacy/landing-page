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
    setActive({
      bold: isOn("bold"),
      italic: isOn("italic"),
      underline: isOn("underline"),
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
    if (selection?.isCollapsed) selectAroundCaret(root);
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand(command);
    setActive((on) => ({
      ...on,
      [command]: isOn(command),
    }));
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
    if (!row || !mark) return;
    event.preventDefault();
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
    if (range) {
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    document.execCommand("insertParagraph");
    document.execCommand(
      "insertText",
      false,
      mark === "•" ? "• " : `${Number(mark) + 1}. `,
    );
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
