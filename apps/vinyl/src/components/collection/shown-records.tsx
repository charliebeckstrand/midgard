'use client'

import { lazy } from 'react'
import { cn } from 'ui/core'
import { useHoldToSelect } from '../../hooks/use-hold-to-select'
import { RECORD_SECTIONS } from '../../utilities/record-sections'
import type { SortKey } from '../../utilities/record-sort'
import type { RecordGridProps } from '../record-grid'
import type { RecordWallProps } from '../record-wall'
import { RecordWall } from '../record-wall'
import { PhoneList } from './phone-list'
import { loadGrid } from './use-phone-list'

/** The server renders the Grid too, for a user who chose it. */
const RecordGrid = lazy(() => loadGrid().then((module) => ({ default: module.RecordGrid })))

/** Props for {@link ShownRecords}. */
type ShownRecordsProps = Omit<RecordWallProps & RecordGridProps, 'section'> & {
	/** The records are in a list, and not on the wall. */
	inList: boolean
	/** The list is that of a phone (see `usePhoneList`). */
	phone: boolean | undefined
	sort: SortKey
}

/** The records in the view that the user chose. */
export function ShownRecords({ inList, phone, sort, recordHref, ...props }: ShownRecordsProps) {
	const { records, selection } = props

	const section = RECORD_SECTIONS[sort]

	const hold = useHoldToSelect((index) => {
		const record = records[index]

		if (record) selection?.toggle(record.id)
	})

	return (
		<>
			<div
				{...(selection && hold)}
				className={cn(
					'contents',
					selection && 'pointer-coarse:select-none [-webkit-touch-callout:none]',
				)}
			>
				{/* CSS selects the first list. Keep its rows when the browser reports the width. */}
				{inList && phone !== false && (
					<div className={cn('contents', phone === undefined && 'sm:hidden')}>
						<PhoneList
							records={records}
							section={section}
							selection={selection}
							onOpen={props.onOpen}
						/>
					</div>
				)}
				{inList && !phone && (
					// The page takes the height of the screen, so many rows scroll under the headers.
					// The foot of the page has the space under the rows.
					// A cell has its own padding from `sm`, so the covers line up with the header.
					<div
						data-view="list"
						className={cn(
							'flex min-h-0 flex-col px-6 sm:px-4',
							phone === undefined && 'max-sm:hidden',
						)}
					>
						<RecordGrid {...props} section={section} />
					</div>
				)}
				{!inList && (
					<RecordWall
						records={records}
						section={section}
						recordHref={recordHref}
						onOpen={props.onOpen}
						selection={selection}
					/>
				)}
			</div>

			{/* The card of the selection covers no record at the end. */}
			{selection?.active && <div className="h-22 shrink-0" />}
		</>
	)
}
