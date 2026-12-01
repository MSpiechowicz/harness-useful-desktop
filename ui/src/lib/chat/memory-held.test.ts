import { describe, expect, it } from 'vitest';

import type { HeldItem } from '$lib/ipc/bindings/HeldItem';
import { HELD_NOTE_UPDATE_ID, sampleHeld } from '$lib/ipc/mock/memory-guards-fixtures';

import { heldView } from './memory-held';

const KEY = '11111111-2222-4333-8444-555555555555';

/** The sample note update, with its arguments replaced. */
function update(args: Record<string, unknown>): HeldItem {
  const sample = sampleHeld(KEY).find((item) => item.heldId === HELD_NOTE_UPDATE_ID)!;

  return { ...sample, arguments: { id: 3, ...args } as HeldItem['arguments'] };
}

function note(item: HeldItem) {
  const view = heldView(item);

  if (view.type !== 'note') {
    throw new Error('a note was expected');
  }

  return view;
}

describe('the note a held update would leave', () => {
  it('is the saved body with the appended text after a line break', () => {
    const view = note(update({ append: 'Check it in WebKitGTK.' }));

    expect(view.note.body).toBe('WebKitGTK falls back to a 60 fps timer here.\nCheck it in WebKitGTK.');
    expect(view.current?.body).toBe('WebKitGTK falls back to a 60 fps timer here.');
  });

  it('appends to the body the update sends when it sends one', () => {
    const view = note(update({ body: 'A new body.', append: '  And more.\r\n' }));

    expect(view.note.body).toBe('A new body.\nAnd more.');
  });

  it('shows the appended text of an update held while the note could not be read', () => {
    const view = note({ ...update({ append: 'Added while the remote was down.' }), current: null });

    expect(view.current).toBeNull();
    expect(view.note.body).toBe('Added while the remote was down.');
  });

  it('adds nothing for an empty append', () => {
    expect(note(update({ append: '  ' })).note.body).toBe('WebKitGTK falls back to a 60 fps timer here.');
  });
});

describe('words the server already normalised', () => {
  it('are compared trimmed and lowercase anyway', () => {
    const view = note(update({ kind: ' Fix ', scope: ' GLOBAL ' }));

    expect(view.note.kind).toBe('fix');
    expect(view.note.scope).toBe('global');
  });

  it('read a script language the same way', () => {
    const script = sampleHeld(KEY).find((item) => item.kind === 'script')!;
    const view = heldView({ ...script, arguments: { ...(script.arguments as object), language: ' Python ', scope: 'Repo ' } as HeldItem['arguments'] });

    expect(view.type === 'script' && [view.script.language, view.script.scope]).toEqual(['python', 'repo']);
  });
});

describe('the note an append goes to', () => {
  /** The sample update with `current` as the server sends it, with an `appendTo` added. */
  function withTarget(appendTo: unknown, args: Record<string, unknown> = { append: 'More.' }): HeldItem {
    const item = update(args);

    return { ...item, current: { ...(item.current as Record<string, unknown>), appendTo } as HeldItem['current'] };
  }

  it('is the note appendTo names when it is not the one asked for', () => {
    expect(note(withTarget({ id: 12, revision: 4 })).appendTo).toBe(12);
  });

  it('is none without appendTo, for the same note, or for a malformed value', () => {
    expect(note(update({ append: 'More.' })).appendTo).toBeNull();
    expect(note(withTarget({ id: 3, revision: 4 })).appendTo).toBeNull();
    expect(note(withTarget('12')).appendTo).toBeNull();
    expect(note(withTarget({ id: '12' })).appendTo).toBeNull();
  });
});
