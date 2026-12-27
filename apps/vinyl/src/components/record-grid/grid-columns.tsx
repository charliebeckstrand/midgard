import type { GridColumn } from 'ui/modules/grid'
import { Rating } from 'ui/rating'
import type { VinylRecord } from '../../types'
import type { ColumnId, GridCoverSize } from '../../utilities/collection-settings'
import { GRADES } from '../../utilities/grades'
import { formatDiscs } from '../../utilities/pressing-text'
import { recordYear } from '../../utilities/record-sort'
import { Price } from '../price'
import { CoverCell } from './cover-cell'

type RecordColumn = GridColumn<VinylRecord> & { id: ColumnId }

/** A column whose cell is its value. Copy takes the value of a cell. */
function textColumn(
	id: ColumnId,
	title: string,
	value: (record: VinylRecord) => string | number | undefined,
): RecordColumn {
	return { id, title, sortable: true, value, cell: value }
}

/** The columns of the Grid. */
export function gridColumns(coverSize: GridCoverSize): RecordColumn[] {
	return [
		{
			id: 'Cover',
			// No spare width: the column is as wide as its cover.
			width: 1,
			cell: (record) => <CoverCell record={record} size={coverSize} />,
		},
		{ ...textColumn('title', 'Title', ({ title }) => title), hideable: false },
		textColumn('artist', 'Artist', ({ artist }) => artist),
		textColumn('year', 'Year', recordYear),
		textColumn('label', 'Label', ({ label }) => label),
		textColumn('number', 'Number', ({ catalogNumber }) => catalogNumber),
		textColumn('format', 'Format', ({ format, discs }) => formatDiscs(format, discs)),
		textColumn(
			'condition',
			'Condition',
			({ mediaCondition }) => mediaCondition && GRADES[mediaCondition],
		),
		{
			id: 'paid',
			title: 'Paid',
			sortable: true,
			value: ({ price }) => price && `${price.amount} ${price.currency}`,
			cell: ({ price }) => price && <Price price={price} />,
		},
		{
			id: 'rating',
			title: 'Rating',
			sortable: true,
			value: ({ rating }) => rating || undefined,
			cell: ({ rating }) => (rating ? <Rating readOnly size="sm" value={rating} /> : null),
		},
	]
}
