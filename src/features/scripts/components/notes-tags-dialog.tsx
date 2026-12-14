"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import {
  NOTES_MAX,
  normaliseTag,
  TAG_MAX_LENGTH,
  TAGS_MAX,
} from "@/features/scripts/model/validation";

import { saveNotes, saveTags } from "../api/scripts-api";
import { toggleMark, type NoteMark } from "../model/note-format";

const FIELD =
  "w-full rounded-control border border-input bg-white px-[11px] text-body-16 text-secondary-900 outline-none placeholder:text-[#9EB6C9] focus-within:border-info-500 focus-within:ring-2 focus-within:ring-info-500/30";
const LABEL = "text-label-14 text-secondary-500";
const NOTES_ICON = "/icons/scripts/notes";

function withTags(
  tags: string[],
  raw: string,
): { tags: string[]; error?: never } | { error: string; tags?: never } {
  const next = [...tags];
  for (const part of raw.split(",")) {
    const tag = normaliseTag(part);
    if (!tag || next.includes(tag)) continue;
    if (tag.length > TAG_MAX_LENGTH)
      return { error: `A tag can be up to ${TAG_MAX_LENGTH} characters` };
    if (next.length >= TAGS_MAX) return { error: `Up to ${TAGS_MAX} tags` };
    next.push(tag);
  }
  return { tags: next };
}

function prefixLines(
  text: string,
  start: number,
  end: number,
  numbered: boolean,
) {
  const from = text.lastIndexOf("\n", start - 1) + 1;
  const nextBreak = text.indexOf("\n", end);
  const to = nextBreak < 0 ? text.length : nextBreak;
  const lines = text
    .slice(from, to)
    .split("\n")
    .map((line, i) => {
      const bare = line.replace(/^(•\s|\d+\.\s)/, "");
      return numbered ? `${i + 1}. ${bare}` : `• ${bare}`;
    })
    .join("\n");
  return {
    value: text.slice(0, from) + lines + text.slice(to),
    caret: from + lines.length,
  };
}

export function NotesTagsDialog({
  scriptId,
  initialNotes,
  initialTags,
  onClose,
  onSaved,
  onNotesSaved,
}: {
  scriptId: string;
  initialNotes: string;
  initialTags: string[];
  onClose: () => void;
  onSaved: (notes: string, tags: string[]) => void;
  onNotesSaved: (notes: string) => void;
}) {
  const [notes, setNotes] = useState(initialNotes);
  const [savedNotes, setSavedNotes] = useState(initialNotes);
  const [tags, setTags] = useState(initialTags);
  const [tagInput, setTagInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    const page = Array.from(document.body.children).filter(
      (el) => el !== dialogRef.current && !el.hasAttribute("inert"),
    );
    for (const el of page) el.setAttribute("inert", "");
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      for (const el of page) el.removeAttribute("inert");
      root.style.overflow = overflow;
      back?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape" && !saving) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  function addTags(raw: string, rest = "") {
    const result = withTags(tags, raw);
    if (!result.tags) {
      setError(result.error);
      setTagInput(rest ? `${raw},${rest}` : raw);
      return;
    }
    setError(null);
    setTags(result.tags);
    setTagInput(rest);
  }

  function onTagChange(value: string) {
    const at = value.lastIndexOf(",");
    if (at < 0) setTagInput(value);
    else addTags(value.slice(0, at), value.slice(at + 1));
  }

  function onTagKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addTags(tagInput);
    } else if (event.key === "Backspace" && !tagInput && tags.length) {
      setTags(tags.slice(0, -1));
    }
  }

  function list(numbered: boolean) {
    const area = noteRef.current;
    if (!area) return;
    const { value, caret } = prefixLines(
      notes,
      area.selectionStart,
      area.selectionEnd,
      numbered,
    );
    if (value.length > NOTES_MAX) return;
    setNotes(value);
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(caret, caret);
    });
  }

  function mark(kind: NoteMark) {
    const area = noteRef.current;
    if (!area) return;
    const next = toggleMark(
      notes,
      area.selectionStart,
      area.selectionEnd,
      kind,
    );
    if (next.value.length > NOTES_MAX) return;
    setNotes(next.value);
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(next.start, next.end);
    });
  }

  async function save() {
    const result = withTags(tags, tagInput);
    if (!result.tags) {
      setError(result.error);
      return;
    }
    const finalTags = result.tags;
    setSaving(true);
    setError(null);
    let noteSaved = false;
    try {
      if (notes.trim() !== savedNotes.trim()) {
        await saveNotes(scriptId, notes);
        noteSaved = true;
        setSavedNotes(notes);
      }
      if (finalTags.join("\n") !== initialTags.join("\n")) {
        await saveTags(scriptId, finalTags);
      }
      onSaved(notes.trim(), finalTags);
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Could not save the notes and tags";
      if (noteSaved) onNotesSaved(notes.trim());
      setError(
        noteSaved
          ? `Your note was saved, but not the tags: ${message}`
          : message,
      );
      setSaving(false);
    }
  }

  return createPortal(
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add Notes & Tags"
      aria-busy={saving || undefined}
    >
      <button
        type="button"
        aria-label="Close"
        disabled={saving}
        className="absolute inset-0 cursor-default bg-scrim max-sm:motion-safe:animate-page-fade sm:bg-black/60"
        onClick={(event) => {
          if (event.detail <= 1) onClose();
        }}
      />

      <div
        ref={panelRef}
        tabIndex={-1}
        className="relative flex h-dvh w-full flex-col overflow-hidden bg-white outline-none max-sm:motion-safe:animate-sheet-in sm:h-auto sm:max-h-full sm:max-w-[448px] sm:rounded-card"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 px-4 pt-4 sm:p-6">
          <h2 className="text-h4-24 text-secondary-900">
            Add Notes &amp; Tags
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="flex transition-opacity hover:opacity-70 disabled:opacity-40"
          >
            <Icon src="/icons/scripts/close.svg" size={24} />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-4 pt-8 sm:px-6 sm:pt-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="script-note" className={LABEL}>
              Add Note
            </Label>
            <div className={`${FIELD} flex h-[165px] flex-col gap-2 py-[15px]`}>
              <textarea
                id="script-note"
                ref={noteRef}
                value={notes}
                maxLength={NOTES_MAX}
                rows={3}
                placeholder="Add a personal note about this medication..."
                onChange={(event) => setNotes(event.target.value)}
                className="min-h-0 w-full flex-1 resize-none bg-transparent outline-none placeholder:text-[#9EB6C9]"
              />
              <div className="flex h-6 shrink-0 items-center justify-between">
                {(
                  [
                    ["**", "Bold", "bold"],
                    ["_", "Italic", "italic"],
                    ["__", "Underline", "underline"],
                  ] as const
                ).map(([kind, label, icon]) => (
                  <button
                    key={kind}
                    type="button"
                    aria-label={label}
                    className="flex transition-opacity hover:opacity-70"
                    onClick={() => mark(kind)}
                  >
                    <Icon src={`${NOTES_ICON}/${icon}.svg`} size={24} />
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Bulleted list"
                  className="flex transition-opacity hover:opacity-70"
                  onClick={() => list(false)}
                >
                  <Icon src={`${NOTES_ICON}/list.svg`} size={24} />
                </button>
                <button
                  type="button"
                  aria-label="Numbered list"
                  className="flex transition-opacity hover:opacity-70"
                  onClick={() => list(true)}
                >
                  <Icon src={`${NOTES_ICON}/list-ol.svg`} size={24} />
                </button>
              </div>
            </div>
            <p className="text-caption-12 text-[#9EB6C9]">
              Enter the token exactly as shown.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="script-tag" className={LABEL}>
              Add Tag
            </Label>
            <input
              id="script-tag"
              value={tagInput}
              maxLength={TAGS_MAX * (TAG_MAX_LENGTH + 2)}
              placeholder="e.g. morning, with-food, important"
              onChange={(event) => onTagChange(event.target.value)}
              onKeyDown={onTagKey}
              onBlur={() => tagInput.trim() && addTags(tagInput)}
              className={`${FIELD} h-14 pt-[14px] pb-[16px]`}
            />
            {tags.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="Tags">
                {tags.map((tag) => (
                  <li
                    key={tag}
                    className="flex h-8 items-center gap-1 rounded-[15px] border border-info-500 bg-primary-500/20 px-[5px] text-caption-12 text-info-500"
                  >
                    {tag}
                    <button
                      type="button"
                      aria-label={`Remove ${tag}`}
                      onClick={() => setTags(tags.filter((t) => t !== tag))}
                      className="flex size-3 transition-opacity hover:opacity-60"
                    >
                      <Icon src={`${NOTES_ICON}/chip-remove.svg`} size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {error && (
            <p role="alert" className="text-caption-12 text-error-500">
              {error}
            </p>
          )}
        </div>

        <div className="flex shrink-0 gap-3 px-4 pt-4 pb-[42px] sm:px-6 sm:pb-6">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="flex-1"
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="lg"
            className="flex-1"
            disabled={saving}
            aria-busy={saving}
            onClick={() => void save()}
          >
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
