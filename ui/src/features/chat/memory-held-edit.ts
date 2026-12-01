import type { ScopeTarget } from '$lib/components/scope/scope-options';
import type { HeldNoteView, HeldScriptView, HeldView } from '$lib/chat/memory-held';
import type { HeldItem } from '$lib/ipc/bindings/HeldItem';
import type { NoteContent } from '$lib/ipc/bindings/NoteContent';

import { blankForm as blankNote, type NoteForm } from '../memory/note-form';
import { blankForm as blankScript, type ScriptForm } from '../memory/script-form';

/**
 * The project a held save is written in, whatever the editor shows: the chat's repository, else its project. Null when it has none, or
 * when the agent named a folder that did not resolve: the server keeps no folder for it and refuses a repository save, so none is offered.
 */
export function heldProjectOf(item: HeldItem): string | null {
  if (item.projectPath === null) {
    return null;
  }

  return item.repoRoot ?? item.projectPath;
}

/** Where the editor shows a save applying: the chat's repository for a repository save, else Global. */
function targetOf(item: HeldItem, scope: 'repo' | 'global'): ScopeTarget {
  const path = heldProjectOf(item);

  return scope === 'repo' && path !== null ? { kind: 'repo', path } : { kind: 'global' };
}

/**
 * Whether the user can edit a held save before saving it. A change to a saved note whose current text was not read (it was held while the
 * remote was unreachable) shows only what it appends: the editor would turn that fragment into the whole note and replace the shared one.
 * An append to a note split into parts would become a whole-body replace, which puts text after the part footer or into a middle part.
 */
export function canEditHeld(view: HeldView): boolean {
  return heldEditBlock(view) === null;
}

/** Why a held save cannot be edited: the saved text was not read, or the text is appended to a note split into parts. Null when it can. */
export function heldEditBlock(view: HeldView): 'unread' | 'chained' | null {
  if (view.type === 'script') {
    return null;
  }

  if (view.chained) {
    return 'chained';
  }

  return view.noteId === null || view.current !== null ? null : 'unread';
}

/** The editor's form for a note an agent wants to save, as the agent sent it. */
export function noteFormOf(item: HeldItem, view: HeldNoteView): NoteForm {
  const { title, body, kind, tags, entities, scope } = view.note;

  return { ...blankNote(targetOf(item, scope)), title, body, kind, tags: [...tags], entities: [...entities] };
}

/** The editor's form for a script an agent wants to save, as the agent sent it. */
export function scriptFormOf(item: HeldItem, view: HeldScriptView): ScriptForm {
  const { name, description, language, body, timeoutSecs, scope } = view.script;

  return { ...blankScript(targetOf(item, scope)), name, description, language, body, timeout: String(timeoutSecs) };
}

/**
 * The note a change to a saved note would make, shaped as the editor takes a note it edits. The editor shows the scope, entities and links
 * of the note and changes none of them, so what is not known here (when it was written, how often it was read) is left empty.
 */
export function noteContentOf(item: HeldItem, view: HeldNoteView): NoteContent {
  const { title, body, kind, tags, scope } = view.note;
  const entities = view.current?.entities ?? view.note.entities;

  return {
    id: view.noteId ?? 0,
    title,
    body,
    kind,
    tags,
    entities,
    scope,
    repo: scope === 'repo' ? heldProjectOf(item) : null,
    place: 'local',
    author: { source: item.client, root: item.repoRoot },
    createdAt: item.createdAt,
    updatedAt: item.createdAt,
    revision: 0,
    hits: 0,
    readOnly: false,
    hidden: false,
  };
}
