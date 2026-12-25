'use client'

import { useRef, useState } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useTimeout } from '../../hooks/use-timeout'
import type { KeyedStore } from '../../utilities/keyed-store'
import { createKeyedStore } from '../../utilities/keyed-store'

/** How long, in milliseconds, the reader must stay on a row before its preview opens: the delay of a tooltip. */
const OPEN_DELAY = 250

/** How long, in milliseconds, after a preview closes the next one opens with no delay, as in a `TooltipGroup`. */
const WARM = 300

/**
 * Which option of a palette shows its preview. The preview follows a move of
 * the reader, by the pointer or by an arrow key. A highlight that a filter
 * change seeds shows none, so no preview opens while the reader types.
 *
 * @internal
 */
export function useCommandPalettePreview() {
	const [previewStore] = useState<KeyedStore<string, boolean>>(() => createKeyedStore(() => false))

	const delay = useTimeout()

	// The option that the preview shows for or waits for, and whether it shows.
	const target = useRef<string | null>(null)

	const shown = useRef(false)

	const closedAt = useRef(Number.NEGATIVE_INFINITY)

	const hidePreview = useStableEvent(() => {
		delay.clear()

		target.current = null

		if (!shown.current) return

		shown.current = false

		closedAt.current = performance.now()

		previewStore.publish(() => false)
	})

	const showPreview = useStableEvent((id: string | null) => {
		if (id === target.current) return

		hidePreview()

		if (id === null) return

		target.current = id

		const open = () => {
			shown.current = true

			previewStore.publish((key) => key === id)
		}

		if (performance.now() - closedAt.current < WARM) open()
		else delay.set(open, OPEN_DELAY)
	})

	return { previewStore, showPreview, hidePreview }
}
