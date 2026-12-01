import { t, tn } from '$lib/i18n/i18n.svelte';
import type { HeldItem } from '$lib/ipc/bindings/HeldItem';
import type { NoteDraft } from '$lib/ipc/bindings/NoteDraft';
import type { NoteKind } from '$lib/ipc/bindings/NoteKind';
import type { ScriptDraft } from '$lib/ipc/bindings/ScriptDraft';
import type { ScriptLanguage } from '$lib/ipc/bindings/ScriptLanguage';
import type { JsonValue } from '$lib/ipc/bindings/serde_json/JsonValue';

type Fields = Record<string, JsonValue>;

const NOTE_KINDS: readonly NoteKind[] = ['decision', 'fix', 'problem', 'outcome', 'optimisation', 'location', 'note'];
const LANGUAGES: readonly ScriptLanguage[] = ['bash', 'sh', 'python', 'node', 'bun'];
const DEFAULT_TIMEOUT_SECS = 60;

/** A note a held save writes, or the note as saved now. */
export interface HeldNoteFields {
  title: string;
  body: string;
  kind: NoteKind;
  tags: string[];
  entities: string[];
  scope: 'repo' | 'global';
}

/** A script a held save writes, or the script it replaces as saved now. */
export interface HeldScriptFields {
  name: string;
  description: string;
  language: ScriptLanguage;
  body: string;
  timeoutSecs: number;
  scope: 'repo' | 'global';
}

export interface HeldNoteView {
  type: 'note';
  heldId: string;
  /** A change to the note `noteId` instead of a new note. */
  noteId: number | null;
  note: HeldNoteFields;
  /** The note as saved now, for an update. */
  current: HeldNoteFields | null;
  /** The note the appended text goes to when that is not `noteId`: the last part of a note split into parts. */
  appendTo: number | null;
  /** The update appends to a note split into parts: the text has to be saved as the agent sent it, not edited into the whole note. */
  chained: boolean;
}

export interface HeldScriptView {
  type: 'script';
  heldId: string;
  script: HeldScriptFields;
  /** The script of that name as saved now, when the save replaces one. */
  current: HeldScriptFields | null;
}

export type HeldView = HeldNoteView | HeldScriptView;

function fieldsOf(value: JsonValue): Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {};
}

function text(value: JsonValue | undefined): string {
  return typeof value === 'string' ? value : '';
}

function words(value: JsonValue | undefined): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

/** A word as the server compares it: trimmed and lowercase. The server stores it that way already, so this only guards a display. */
function normal(value: JsonValue | undefined): string | undefined {
  return typeof value === 'string' ? value.trim().toLowerCase() : undefined;
}

function pick<T extends string>(value: JsonValue | undefined, allowed: readonly T[], fallback: T): T {
  const word = normal(value);

  return allowed.find((candidate) => candidate === word) ?? fallback;
}

function scopeOf(value: JsonValue | undefined, fallback: 'repo' | 'global'): 'repo' | 'global' {
  const word = normal(value);

  return word === 'global' || word === 'repo' ? word : fallback;
}

/** An appended text as the server keeps it before joining: line breaks as `\n`, trimmed. */
function appended(value: JsonValue | undefined): string {
  return typeof value === 'string' ? value.replace(/\r\n|[\r\v\f\u0085\u2028\u2029]/g, '\n').trim() : '';
}

/** The note an append goes to, when the server names one other than the note asked for: `current.appendTo.id`. */
function appendTargetOf(current: Fields, asked: number | null): number | null {
  const target = fieldsOf(current.appendTo ?? null).id;

  return typeof target === 'number' && Number.isInteger(target) && target > 0 && target !== asked ? target : null;
}

const PART_TITLE = /\s\((\d{1,2})\/(\d{1,2})\)$/;
const PART_FOOTER = /^Part (\d{1,2}) of (\d{1,2})( · previous #\d+)?( · next #\d+)?$/;
const MAX_PARTS = 10;

/** Whether a note is a part of a split note: its title ends ` (k/n)` and its last line is the footer `Part k of n · previous #id · next #id` for the same k and n. */
function isPart(note: HeldNoteFields | null): boolean {
  if (note === null) {
    return false;
  }

  const title = PART_TITLE.exec(note.title.trim());
  const footer = PART_FOOTER.exec(note.body.trimEnd().split('\n').pop()?.trim() ?? '');

  if (title === null || footer === null) {
    return false;
  }

  const [k, n] = [Number(title[1]), Number(title[2])];

  // A split note has at least two parts, as Harness Memory makes them: `X (1/1)` is a plain note.
  return k >= 1 && k <= n && n >= 2 && n <= MAX_PARTS && Number(footer[1]) === k && Number(footer[2]) === n;
}

function whole(value: JsonValue | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : DEFAULT_TIMEOUT_SECS;
}

function noteOf(fields: Fields, fallback: HeldNoteFields): HeldNoteFields {
  return {
    title: 'title' in fields ? text(fields.title) : fallback.title,
    body: 'body' in fields ? text(fields.body) : fallback.body,
    kind: 'kind' in fields ? pick(fields.kind, NOTE_KINDS, fallback.kind) : fallback.kind,
    tags: 'tags' in fields ? words(fields.tags) : fallback.tags,
    entities: 'entities' in fields ? words(fields.entities) : fallback.entities,
    scope: scopeOf(fields.scope, fallback.scope),
  };
}

function scriptOf(fields: Fields, fallback: HeldScriptFields): HeldScriptFields {
  // The agent's arguments are snake case, the script as saved now is camel case.
  const timeout = 'timeout_secs' in fields ? fields.timeout_secs : fields.timeoutSecs;

  return {
    name: 'name' in fields ? text(fields.name) : fallback.name,
    description: 'description' in fields ? text(fields.description) : fallback.description,
    language: 'language' in fields ? pick(fields.language, LANGUAGES, fallback.language) : fallback.language,
    body: 'body' in fields ? text(fields.body) : fallback.body,
    timeoutSecs: timeout === undefined ? fallback.timeoutSecs : whole(timeout),
    scope: scopeOf(fields.scope, fallback.scope),
  };
}

/**
 * The note an update leaves: the body is the one the agent sent, else the saved one, with `append` added after a line break, as the
 * server joins them. Showing the sum keeps an append from hiding in a card that would otherwise show the saved body unchanged.
 */
function updatedOf(fields: Fields, saved: HeldNoteFields): HeldNoteFields {
  const note = noteOf(fields, saved);
  const append = appended(fields.append);

  if (append === '') {
    return note;
  }

  return { ...note, body: note.body === '' ? append : `${note.body}\n${append}` };
}

/** What a held save would save, read from the arguments the agent sent (and the saved version it changes) as far as they are well formed. */
export function heldView(item: HeldItem): HeldView {
  const args = fieldsOf(item.arguments);
  const current = fieldsOf(item.current);
  const inRepo = item.repoRoot !== null || item.projectPath !== null;

  if (item.kind === 'script') {
    const blank: HeldScriptFields = { name: '', description: '', language: 'bash', body: '', timeoutSecs: DEFAULT_TIMEOUT_SECS, scope: inRepo ? 'repo' : 'global' };
    const replaced = Object.keys(current).length > 0 ? scriptOf(current, blank) : null;

    return { type: 'script', heldId: item.heldId, script: scriptOf(args, replaced ?? blank), current: replaced };
  }

  const blank: HeldNoteFields = { title: '', body: '', kind: 'note', tags: [], entities: [], scope: inRepo ? 'repo' : 'global' };
  const before = item.tool === 'note_update' && Object.keys(current).length > 0 ? noteOf(current, blank) : null;
  const id = item.tool === 'note_update' ? (typeof args.id === 'number' ? args.id : typeof current.id === 'number' ? current.id : null) : null;

  // An update held while the note cannot be read has no saved version: what it appends still has to show.
  const note = item.tool === 'note_update' ? updatedOf(args, before ?? blank) : noteOf(args, blank);

  const appendTo = appendTargetOf(current, id);
  const chained = item.tool === 'note_update' && (appendTo !== null || (appended(args.append) !== '' && isPart(before)));

  return { type: 'note', heldId: item.heldId, noteId: id, note, current: before, appendTo, chained };
}

/** How many of each these are: "1 note", "2 scripts", or "1 note and 2 scripts". */
export function heldSummary(items: readonly HeldItem[]): string {
  const scriptCount = items.filter((item) => item.kind === 'script').length;
  const noteCount = items.length - scriptCount;
  const notes = tn('memory.guards.waiting.notes', noteCount);
  const scripts = tn('memory.guards.waiting.scripts', scriptCount);

  if (noteCount > 0 && scriptCount > 0) {
    return t('memory.guards.waiting.both', { notes, scripts });
  }

  return noteCount > 0 ? notes : scripts;
}

/** What a held item is called in a short line: a note's title or a script's name. */
export function heldTitle(item: HeldItem): string {
  const view = heldView(item);

  return view.type === 'note' ? view.note.title : view.script.name;
}

/** The `edited` draft for a held save: only the fields the tool takes, as the user left them. */
export function editedNote(item: HeldItem, draft: NoteDraft): JsonValue {
  const { title, body, kind, tags } = draft;

  return item.tool === 'note_update' ? { title, body, kind, tags } : { title, body, kind, tags, entities: draft.entities, scope: draft.scope };
}

export function editedScript(draft: ScriptDraft): JsonValue {
  return { name: draft.name, description: draft.description, language: draft.language, body: draft.body, timeoutSecs: draft.timeoutSecs, scope: draft.scope };
}

const LONG_LINES = 10;
const LONG_CHARS = 700;

/** Whether a body is long enough to be cut short with "Show all" in the card. */
export function isLong(text: string): boolean {
  return text.length > LONG_CHARS || text.split('\n').length > LONG_LINES;
}
