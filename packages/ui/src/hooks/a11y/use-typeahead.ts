'use client'

import { useMemo, useRef } from 'react'
import { foldText } from '../../core/fold-text'
import { accessibleName } from '../../utilities/accessible-name'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import type { Timeout } from '../use-timeout'
import { useTimeout } from '../use-timeout'

/** Idle window after which the type-ahead buffer resets. @internal */
export const TYPEAHEAD_TIMEOUT_MS = 500

/**
 * Whether a key event must drive type-ahead: a lone printable character. Space is
 * not one, because it activates an item. It can go on with a prefix
 * ({@link matchTypeahead}).
 *
 * @internal
 */
export function isTypeaheadKey(
	event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>,
): boolean {
	return event.key.length === 1 && event.key !== ' ' && !hasBrowserModifier(event)
}

/**
 * Mutable buffer backing one type-ahead instance. `reset` is the idle timer
 * that clears `query`.
 *
 * @internal
 */
export type TypeaheadState = { query: string; reset: Timeout }

/**
 * Extends the type-ahead buffer with `key` and walks `count` candidates from
 * `labelAt`, skipping any `isDisabled` index, to find the next match. The
 * match ignores the case and the accents of the label ({@link foldText}), so
 * the key "e" reaches "École". Shared by the DOM matcher
 * ({@link matchTypeahead}) and the index-based matcher of {@link useTypeahead};
 * see {@link matchTypeahead} for the buffer semantics.
 *
 * @internal
 */
function matchTypeaheadCore(
	state: TypeaheadState,
	count: number,
	labelAt: (index: number) => string,
	isDisabled: ((index: number) => boolean) | undefined,
	key: string,
	currentIndex: number,
): number | null {
	const space = key === ' '

	// Space starts no prefix.
	if (space && state.query === '') return null

	const typed = state.query

	state.reset.set(() => {
		state.query = ''
	}, TYPEAHEAD_TIMEOUT_MS)

	const char = foldText(key)

	// A key that folds to no text, such as a lone combining mark, adds nothing
	// to the prefix, as the fold of each label drops it too. It still restarts
	// the idle window, because a key press is not idle time.
	if (char === '') return null

	state.query += char

	// The presses repeat one key when the buffer holds only copies of its fold.
	// A fold can hold more than one code point, such as the jamo of a Hangul
	// syllable, so the test compares whole folds, not code points.
	const repeated = state.query.replaceAll(char, '') === ''

	const query = repeated ? char : state.query

	const start = repeated ? currentIndex + 1 : Math.max(currentIndex, 0)

	for (let offset = 0; offset < count; offset++) {
		const index = (start + offset) % count

		if (isDisabled?.(index)) continue

		if (foldText(labelAt(index)).startsWith(query)) return index
	}

	// A Space that no label has at this place is not a part of the prefix.
	if (space) state.query = typed

	return null
}

/** The label part of a row, such as `menu-label`, `listbox-label`, or `tree-item-label`. */
const LABEL_SLOT = '[data-slot$="-label"]'

/**
 * The text of `item` that a typed `key` matches: its accessible name. A Space
 * matches only the label part of the row, if it has one. In the name, a space also
 * comes before the shortcut, the description, or the suffix after the label. The
 * reader who types "cut" and presses Space picks "Cut ⌘X".
 */
function typedText(item: HTMLElement, key: string): string {
	return accessibleName((key === ' ' && item.querySelector(LABEL_SLOT)) || item)
}

/**
 * Extend the type-ahead buffer with `key` and return the index of the next
 * matching item, or null. Repeated presses of the same character cycle through
 * items that start with it (search resumes past `currentIndex`). Distinct
 * characters build a prefix matched from `currentIndex` onward. The buffer
 * self-clears after a 500 ms idle window. A Space extends a prefix only when
 * a label goes on with it, as "new f" does for "New folder" ({@link typedText}).
 * It never starts one.
 *
 * @internal
 */
export function matchTypeahead(
	state: TypeaheadState,
	items: HTMLElement[],
	key: string,
	currentIndex: number,
): number | null {
	return matchTypeaheadCore(
		state,
		items.length,
		(index) => {
			const item = items[index]

			return item ? typedText(item, key) : ''
		},
		undefined,
		key,
		currentIndex,
	)
}

/**
 * WAI-ARIA type-ahead (jump to the item whose label starts with recently typed
 * characters). Owns one instance's buffer and its idle-reset timer, cleared on
 * unmount. It returns stable matchers over that shared buffer. `match` carries
 * `matchTypeahead` semantics, where the label of an item is its accessible name
 * (`accessibleName`).
 * `matchIndexed` matches against `getTextValue(index)` over a `count`-sized
 * data source, skipping the indices that `isDisabled` marks, so type-ahead
 * reaches items outside a virtualized window. A widget routes each keypress
 * to exactly one of the two, so sharing the buffer is safe.
 *
 * @internal
 */
export function useTypeahead() {
	const reset = useTimeout()

	const stateRef = useRef<TypeaheadState>({ query: '', reset })

	return useMemo(
		() => ({
			match: (items: HTMLElement[], key: string, currentIndex: number) =>
				matchTypeahead(stateRef.current, items, key, currentIndex),
			matchIndexed: (
				count: number,
				getTextValue: (index: number) => string,
				isDisabled: ((index: number) => boolean) | undefined,
				key: string,
				currentIndex: number,
			) => matchTypeaheadCore(stateRef.current, count, getTextValue, isDisabled, key, currentIndex),
		}),
		[],
	)
}
