'use client'

import type { RefObject } from 'react'
import { useEffect, useState } from 'react'
import { readRowIndex } from '../../primitives/virtual/use-virtual-focus-keep'
import { subscribeDocumentEvent } from '../../utilities/document-listener'

/** The 0-based indices of the first page and the last page of a selection. */
type SelectedPages = { first: number; last: number }

/** The pages of `list` between the two ends of the selection, or `null` where no end is in one. */
function readSelectedPages(list: HTMLElement): SelectedPages | null {
	const selection = document.getSelection()

	if (!selection || selection.isCollapsed) return null

	const ends = [selection.anchorNode, selection.focusNode].flatMap((node) => {
		const element = node instanceof Element ? node : node?.parentElement

		return element && list.contains(element) ? (readRowIndex(element, list) ?? []) : []
	})

	return ends.length > 0 ? { first: Math.min(...ends), last: Math.max(...ends) } : null
}

function samePages(prev: SelectedPages | null, next: SelectedPages | null) {
	return prev?.first === next?.first && prev?.last === next?.last
}

/**
 * Finds the pages of `list` that hold selected text: the page of each end of the selection, and
 * each page between them. Each page has its 0-based index in `data-index`.
 *
 * @remarks The selection of the browser loses an end whose node leaves the document, and a copy
 * reads only the text that is there. The column thus keeps these pages mounted out of view.
 *
 * An end outside `list` names no page. A Select All of the document has its two ends there, so it
 * does not mount each page of a long document.
 * @returns The first index and the last index, or `null` with no selected text in `list`.
 * @internal
 */
export function usePdfViewerSelectedPages(list: RefObject<HTMLElement | null>) {
	const [pages, setPages] = useState<SelectedPages | null>(null)

	useEffect(
		() =>
			subscribeDocumentEvent('selectionchange', () => {
				const { current } = list

				const next = current ? readSelectedPages(current) : null

				// A drag changes the selection at each move, and mostly in the same pages.
				setPages((prev) => (samePages(prev, next) ? prev : next))
			}),
		[list],
	)

	return pages
}
