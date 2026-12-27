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

/** The columns of the Grid. Only a wide screen has headers, so only there a column is `sortable`. */
export function gridColumns(coverSize: GridCoverSize, sortable: boolean): RecordColumn[] {
	return [
		{
			id: 'Cover',
			sortable: false,
			// No spare width: the column is as wide as its cover.
			width: 1,
			cell: (record) => <CoverCell record={record} size={coverSize} />,
		},
		{ id: 'title', title: 'Title', sortable, hideable: false, cell: ({ title }) => title },
		{ id: 'artist', title: 'Artist', sortable, cell: ({ artist }) => artist },
		{ id: 'year', title: 'Year', sortable, cell: recordYear },
		{ id: 'label', title: 'Label', sortable, cell: ({ label }) => label },
		{ id: 'number', title: 'Number', sortable, cell: ({ catalogNumber }) => catalogNumber },
		{
			id: 'format',
			title: 'Format',
			sortable,
			cell: ({ format, discs }) => formatDiscs(format, discs),
		},
		{
			id: 'condition',
			title: 'Condition',
			sortable,
			cell: ({ mediaCondition }) => mediaCondition && GRADES[mediaCondition],
		},
		{ id: 'paid', title: 'Paid', sortable, cell: ({ price }) => price && <Price price={price} /> },
		{
			id: 'rating',
			title: 'Rating',
			sortable,
			cell: ({ rating }) => (rating ? <Rating readOnly size="sm" value={rating} /> : null),
		},
	]
}
