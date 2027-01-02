import { cn } from 'ui/core'
import { useHoldToSelect } from '../../hooks/use-hold-to-select'
import { RECORD_SECTIONS } from '../../utilities/record-sections'
import type { SortKey } from '../../utilities/record-sort'
import type { RecordWallProps } from '../record-wall'
import { RecordWall } from '../record-wall'
import { RecordList } from './record-list'

/** Props for {@link ShownRecords}. */
type ShownRecordsProps = Omit<RecordWallProps, 'section'> & {
	/** The records are in a list, and not on the wall. */
	inList: boolean
	sort: SortKey
}

/** The records in the view that the user chose. */
export function ShownRecords({ inList, sort, recordHref, ...props }: ShownRecordsProps) {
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
				{inList ? (
					<RecordList {...props} section={section} />
				) : (
					<RecordWall {...props} section={section} recordHref={recordHref} />
				)}
			</div>

			{/* The card of the selection covers no record at the end. */}
			{selection?.active && <div className="h-20 shrink-0" />}
		</>
	)
}
