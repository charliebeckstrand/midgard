'use client'

import type { ReactNode } from 'react'
import { Activity } from 'react'
import { useHeldOnClose } from 'ui/hooks'
import type { MapRecord } from '../../types'
import type { RecordTools } from '../record-details'
import { RecordDetails, RecordMenu } from '../record-details'
import { TrailDrawer } from '../trail-drawer'

/** Props for {@link IndexDrawer}. */
export type IndexDrawerProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** The name of the list, the same as the menu item that opens it. It is the first crumb. */
	title: string
	/** The record that the reader went into from the list, or `null` on the list. */
	opened: MapRecord | null
	/** Goes back from the open record to the list. */
	onBack: () => void
	/** The address that `onBack` writes, for the link of the first crumb. */
	backHref: string
	/** What the open record needs from the app. */
	tools: RecordTools
	/** The list, an `IndexGrid`. */
	children: ReactNode
}

/** The props of an {@link IndexDrawer} that the app gives, and not the list of one kind. */
export type IndexFrame = Omit<IndexDrawerProps, 'title' | 'children'>

/**
 * The ref of the list, whose cleanup runs as the list hides. The row that
 * opened the record has the focus then, and the browser would drop it to the
 * page, behind the drawer. It goes to the drawer, as it does when a row of the
 * nearby drawer unmounts, so the next Tab is the first crumb.
 */
function keepFocusInDrawer(list: HTMLDivElement | null) {
	return () => {
		if (list?.contains(document.activeElement)) {
			list.closest<HTMLElement>('[role="dialog"][tabindex]')?.focus({ preventScroll: true })
		}
	}
}

/**
 * The drawer over every record of one kind: the list, and the record that the
 * reader went into from it. My places and My trips are each one of these.
 *
 * The trail starts at the list and not at a region, such as `My places › Cream
 * Northwest`, because the list is where the reader came from and where the crumb
 * takes them back to.
 *
 * The list stays mounted and hidden under an open record. The search, the sort,
 * the filters, and the scroll position are thus as the reader left them.
 */
export function IndexDrawer({
	open,
	onOpenChange,
	title,
	opened,
	onBack,
	backHref,
	tools,
	children,
}: IndexDrawerProps) {
	// A closing panel gets no record, so it shows the last one through its exit.
	const record = useHeldOnClose(opened, open)

	const onList = record === null

	// The hidden list keeps the props that it last showed. A record moves the map
	// to its own view, and a list that followed that view would change its rows
	// and lose its scroll position.
	const list = useHeldOnClose(children, onList)

	return (
		<TrailDrawer
			open={open}
			onOpenChange={onOpenChange}
			steps={
				record === null
					? [{ label: title }]
					: [{ label: title, link: { href: backHref, onPick: onBack } }, { label: record.name }]
			}
			menu={record === null ? null : <RecordMenu record={record} {...tools} />}
			// The grid shrinks to the height that the panel leaves, and scrolls its rows.
			// A percentage height cannot do that, because the panel has no height of its
			// own.
			bodyClassName={onList ? 'flex flex-col' : undefined}
		>
			<Activity mode={onList ? 'visible' : 'hidden'}>
				{/* The cap keeps the map in view above a long list. While the on-screen
				keyboard is up, the list can take all of the screen that is left. The cap is
				not on the panel: a panel whose cap changes with its step jumps to the next
				height and does not travel to it. */}
				<div ref={keepFocusInDrawer} className="flex max-h-[75dvh] min-h-0 flex-col">
					{list}
				</div>
			</Activity>

			{record === null ? null : <RecordDetails record={record} {...tools} />}
		</TrailDrawer>
	)
}
