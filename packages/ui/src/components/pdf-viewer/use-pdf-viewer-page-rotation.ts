'use client'

import { useCallback, useState } from 'react'
import { wrap } from '../../utilities/keyboard-navigation'

/**
 * Whether a rotation swaps the page's width and height in layout: true at 90° and 270°.
 *
 * @remarks Exported so the one fact has one source: a caller that took `rotation` and
 * `transposed` as separate inputs could be handed a contradictory pair.
 * @internal
 */
export function isRotationTransposed(rotation: number): boolean {
	const normalized = wrap(rotation, 360)

	return normalized === 90 || normalized === 270
}

/** The rotation state returned by {@link usePdfViewerPageRotation}. @internal */
type PageRotationResult = {
	/** The raw rotation of a 1-based page in degrees. Can be ≥ 360. */
	getRotation: (page: number) => number
	/** Rotates the active page 90° clockwise. */
	rotate: () => void
}

/**
 * Manages per-page rotation state. Each page tracks its rotation independently;
 * navigating away from a rotated page and back preserves it. Every page starts
 * unrotated.
 *
 * @param documentKey - Identity of the current document; rotations reset when it
 * changes, so a new document starts unrotated.
 * @returns `{ getRotation, rotate }`: the rotation of each page, and the turn of the active page.
 * @internal
 */
export function usePdfViewerPageRotation(page: number, documentKey?: unknown): PageRotationResult {
	const [rotations, setRotations] = useState<Record<number, number>>({})

	// Per-page rotations belong to one document; clear them when the document
	// changes. Reset in render (not an effect) so a document swap's first paint
	// doesn't briefly reuse the previous document's rotation for the same page
	// index.
	const [prevDocumentKey, setPrevDocumentKey] = useState(documentKey)

	if (prevDocumentKey !== documentKey) {
		setPrevDocumentKey(documentKey)

		setRotations({})
	}

	const getRotation = useCallback((number: number) => rotations[number] ?? 0, [rotations])

	const rotate = useCallback(() => {
		setRotations((prev) => ({ ...prev, [page]: (prev[page] ?? 0) + 90 }))
	}, [page])

	return { getRotation, rotate }
}
