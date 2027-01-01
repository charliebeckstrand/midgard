'use client'

import type { RefObject } from 'react'
import { lazy, useEffect, useEffectEvent, useState } from 'react'
import { useIntentLoad } from 'ui/hooks'
import { useToast } from 'ui/toast'
import type { AlbumViewerProps } from '../album-viewer'
import { findCover } from '../cover-art'

const loadViewer = () => import('../album-viewer')

const AlbumViewer = lazy(() => loadViewer().then((module) => ({ default: module.AlbumViewer })))

/**
 * What opened a record: the control that takes the focus back, and the cover that the viewer
 * raises. Enter comes from the table of the Grid, whose active cell tells the row.
 */
export function recordOrigin(id: string, trigger: HTMLElement | null) {
	const active = trigger?.getAttribute('aria-activedescendant')
	const row = active ? document.getElementById(active)?.closest('tr') : trigger

	return {
		id,
		trigger: trigger?.closest('table') ?? trigger ?? undefined,
		thumbnail: findCover(row),
	}
}

/** Props for {@link OpenRecord}. */
type OpenRecordProps = AlbumViewerProps & {
	/** The box of the page, which has the records. */
	page: RefObject<HTMLDivElement | null>
}

/**
 * The viewer of the open record. A record that the address opens is in the
 * server render, so the viewer paints with the page. The hydration then waits
 * for the code of the viewer. On a page that opens with no record, the viewer
 * comes once its code loads.
 */
export function OpenRecord({ page, ...props }: OpenRecordProps) {
	const { toast } = useToast()

	const { module, request, preload } = useIntentLoad(loadViewer)

	const open = props.record !== undefined

	const [opensWithPage] = useState(open)

	const load = useEffectEvent(() =>
		request(
			() => {},
			() => {
				toast({ severity: 'error', title: "Couldn't open the record." })

				// The record closes, so the next press opens it, and loads again.
				props.onClose()
			},
		),
	)

	// A finger can reach a record before the idle load. Only the click opens it.
	useEffect(() => {
		const root = page.current

		if (!root || module) return

		const prepare = ({ target }: PointerEvent) => {
			if (target instanceof Element && target.closest('[data-row-index]')) preload()
		}

		root.addEventListener('pointerdown', prepare, true)

		return () => root.removeEventListener('pointerdown', prepare, true)
	}, [module, page, preload])

	// The address can open a record before the idle load.
	useEffect(() => {
		if (open) load()
	}, [open])

	if (opensWithPage) return <AlbumViewer {...props} />

	return module && <module.AlbumViewer {...props} />
}
