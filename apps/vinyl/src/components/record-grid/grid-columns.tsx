import { DateTime } from 'ui/date-time'
import type { GridColumn } from 'ui/modules/grid'
import { Rating } from 'ui/rating'
import type { VinylFolder, VinylRecord } from '../../types'
import type { ColumnId, GridCoverSize } from '../../utilities/collection-settings'
import { folderName } from '../../utilities/folders'
import { GRADES } from '../../utilities/grades'
import { formatDiscs } from '../../utilities/pressing-text'
import { recordYear } from '../../utilities/record-sort'
import { Price } from '../price'
import { CoverCell } from './cover-cell'

type RecordColumn = GridColumn<VinylRecord> & { id: ColumnId }

/** The format of the day that a record came in, in the time zone of the user. */
const DAY_FORMAT = { dateStyle: 'medium' } satisfies Intl.DateTimeFormatOptions

/** A column whose cell is its value. Copy takes the value of a cell. */
function textColumn(
	id: ColumnId,
	title: string,
	value: (record: VinylRecord) => string | number | undefined,
): RecordColumn {
	return { id, title, value, cell: value }
}

/** The columns of the Grid. The folder has no sort, because the menu of the title shows each folder by itself. */
export function gridColumns(
	coverSize: GridCoverSize,
	folders: readonly VinylFolder[],
	selecting = false,
): RecordColumn[] {
	return [
		{
			id: 'Cover',
			sortable: false,
			// No spare width: the column is as wide as its cover.
			width: 1,
			cell: (record) => <CoverCell record={record} size={coverSize} selecting={selecting} />,
		},
		{ ...textColumn('title', 'Title', ({ title }) => title), hideable: false },
		textColumn('artist', 'Artist', ({ artist }) => artist),
		textColumn('year', 'Year', recordYear),
		textColumn('label', 'Label', ({ label }) => label),
		{
			...textColumn('folder', 'Folder', ({ folderId }) => folderName(folderId, folders)),
			sortable: false,
		},
		textColumn('number', 'Number', ({ catalogNumber }) => catalogNumber),
		textColumn('format', 'Format', ({ format, discs }) => formatDiscs(format, discs)),
		textColumn(
			'condition',
			'Record condition',
			({ mediaCondition }) => mediaCondition && GRADES[mediaCondition],
		),
		{
			id: 'paid',
			title: 'Price',
			// The code of the currency, because a `$` names more than one.
			value: ({ price }) => price && `${price.amount} ${price.currency}`,
			cell: ({ price }) => price && <Price price={price} />,
		},
		{
			id: 'rating',
			title: 'Rating',
			value: ({ rating }) => rating || undefined,
			// A block, because the line of the text would hold the stars too high in the row.
			cell: ({ rating }) =>
				rating ? <Rating readOnly size="sm" value={rating} className="flex" /> : null,
			// On a phone, each cell is a line of the row, and the padding of an empty one still takes
			// space. The margin gives that space back. The cell stays, because the cursor of the
			// keyboard goes to it.
			cellProps: ({ rating }) =>
				rating ? {} : { className: 'max-sm:-mt-[calc(2*var(--grid-row-padding))]' },
		},
		{
			id: 'added',
			title: 'Date added',
			value: ({ createdAt }) => createdAt,
			cell: ({ createdAt }) => <DateTime value={createdAt} format={DAY_FORMAT} />,
		},
	]
}
