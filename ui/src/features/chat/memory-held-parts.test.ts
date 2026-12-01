import { render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';

import { heldView } from '$lib/chat/memory-held';
import type { HeldItem } from '$lib/ipc/bindings/HeldItem';
import { HELD_NOTE_APPEND_ID, sampleHeld } from '$lib/ipc/mock/memory-guards-fixtures';
import { defaultGuards } from '$lib/stores/memory-chat';
import { memoryChat } from '$lib/stores/memoryChat.svelte';
import { memoryHeld } from '$lib/stores/memoryHeld.svelte';

import MemoryChatRow from './MemoryChatRow.svelte';
import { canEditHeld } from './memory-held-edit';

const AGENT = 'agent-parts';
const KEY = '11111111-2222-4333-8444-555555555555';
const LINE = /The added text goes to note #12, the last part of this note\./;

/** The sample append, with `appendTo` in the note as it was held. */
function show(appendTo: unknown): HTMLElement {
  const items: HeldItem[] = sampleHeld(KEY)
    .filter((item) => item.heldId === HELD_NOTE_APPEND_ID)
    .map((item) => ({ ...item, current: { ...(item.current as Record<string, unknown>), ...(appendTo === undefined ? {} : { appendTo }) } as HeldItem['current'] }));

  memoryChat.attach(AGENT, { key: KEY, guards: defaultGuards({ notes: true, scripts: true }) });
  memoryHeld.items = items;
  render(MemoryChatRow, { agentKey: AGENT });

  return screen.getByRole('heading', { name: 'Source files stay under 500 lines' }).closest('article') as HTMLElement;
}

afterEach(() => {
  memoryChat.release(AGENT);
  memoryHeld.items = [];
});

describe('the held card of an append to a part of a split note', () => {
  it('says which note the text goes to', () => {
    expect(within(show({ id: 12, revision: 3 })).getByText(LINE)).toBeInTheDocument();
  });

  it('says nothing without appendTo', () => {
    expect(within(show(undefined)).queryByText(LINE)).toBeNull();
  });

  it('says nothing when the text goes to the note asked for', () => {
    expect(within(show({ id: 7, revision: 3 })).queryByText(/The added text goes to/)).toBeNull();
  });
});

const FOOTER = 'Part 2 of 2 · previous #11';

/** The sample append with its saved note replaced, and `appendTo` added when given. */
function held(current: Record<string, unknown>, args: Record<string, unknown> = { append: 'More.' }): HeldItem {
  const sample = sampleHeld(KEY).find((item) => item.heldId === HELD_NOTE_APPEND_ID)!;

  return { ...sample, arguments: { id: 7, ...args } as HeldItem['arguments'], current: { ...(sample.current as Record<string, unknown>), ...current } as HeldItem['current'] };
}

describe('whether a held note update can be edited', () => {
  it('can for a plain append', () => {
    expect(canEditHeld(heldView(held({})))).toBe(true);
  });

  it('cannot for an append that goes to another note', () => {
    expect(canEditHeld(heldView(held({ appendTo: { id: 12, revision: 1 } })))).toBe(false);
  });

  it('cannot for an append to a part whose title and footer agree', () => {
    const view = heldView(held({ title: 'Long note (2/2)', body: `Text.\n\n${FOOTER}` }));

    expect(view.type === 'note' && view.chained).toBe(true);
    expect(canEditHeld(view)).toBe(false);
  });

  it('can when the title says part but the body has no footer, or the footer disagrees', () => {
    expect(canEditHeld(heldView(held({ title: 'Long note (1/2)' })))).toBe(true);
    expect(canEditHeld(heldView(held({ title: 'Long note (1/2)', body: `Text.\n\n${FOOTER}` })))).toBe(true);
  });

  it('can for a note of one part, which Harness Memory never makes', () => {
    expect(canEditHeld(heldView(held({ title: 'Short note (1/1)', body: 'Text.\n\nPart 1 of 1' })))).toBe(true);
  });

  it('can for a body change without an append on a part', () => {
    expect(canEditHeld(heldView(held({ title: 'Long note (2/2)', body: `Text.\n\n${FOOTER}` }, { body: 'New.' })))).toBe(true);
  });
});

describe('the Edit button of an append to a split note', () => {
  it('is disabled and says why, while Save and Skip stay', () => {
    const card = show({ id: 12, revision: 3 });

    expect(within(card).getByRole('button', { name: 'Edit' })).toBeDisabled();
    expect(within(card).getByRole('button', { name: 'Edit' })).toHaveAttribute('title', expect.stringContaining('split into parts'));
    expect(within(card).getByRole('button', { name: 'Save' })).toBeEnabled();
    expect(within(card).getByRole('button', { name: 'Skip' })).toBeEnabled();
  });

  it('stays enabled for a plain append', () => {
    expect(within(show(undefined)).getByRole('button', { name: 'Edit' })).toBeEnabled();
  });
});
