"use client";

import { useEffect, useRef, useState, type ClipboardEvent } from "react";

import { Icon } from "@/components/ui/icon";

import { editorSpans, fillEditor, noteText } from "../model/note-format";

const NOTES_ICON = "/icons/scripts/notes";

const FORMATS = [
  ["bold", "Bold"],
  ["italic", "Italic"],
  ["underline", "Underline"],
] as const;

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
    ref.current?.focus();
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand(command);
    changed();
  }

  function list(numbered: boolean) {
    const root = ref.current;
    if (!root) return;
    root.focus();
    listed.current = true;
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

    const rows = [...root.children] as HTMLElement[];
    let range: Range | null = null;
    if (saved) {
      range = document.createRange();
      range.setStart(...saved.start);
      range.setEnd(...saved.end);
    }
    let picked = range ? rows.filter((row) => range.intersectsNode(row)) : [];
    if (!picked.length) {
      const at =
        range && rows.find((row) => row.contains(range.startContainer));
      picked = [at ?? rows[rows.length - 1]];
    }
    picked.forEach((row, i) => {
      const prefix = numbered ? `${i + 1}. ` : "• ";
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      const first = walker.nextNode() as Text | null;
      if (!first) {
        row.replaceChildren(document.createTextNode(prefix));
        return;
      }
      first.data = prefix + first.data.replace(/^(•\s|\d+\.\s)/, "");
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
            className="flex transition-opacity hover:opacity-70"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => format(command)}
          >
            <Icon src={`${NOTES_ICON}/${command}.svg`} size={24} />
          </button>
        ))}
        <button
          type="button"
          aria-label="Bulleted list"
          className="flex transition-opacity hover:opacity-70"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => list(false)}
        >
          <Icon src={`${NOTES_ICON}/list.svg`} size={24} />
        </button>
        <button
          type="button"
          aria-label="Numbered list"
          className="flex transition-opacity hover:opacity-70"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => list(true)}
        >
          <Icon src={`${NOTES_ICON}/list-ol.svg`} size={24} />
        </button>
      </div>
    </>
  );
}
