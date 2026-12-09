import type { ComponentProps, ReactNode } from 'react'
import { IntlMessage } from '../../primitives/intl'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { k } from '../../recipes/kata/table'
import { Alert } from '../alert'
import { TableBody } from './table-body'
import { TableCell } from './table-cell'
import { TableRow } from './table-row'

const messages = defineMessages({
	noItems: {
		id: 'ui.table.noItems',
		defaultMessage: 'No items',
		description: 'The title of the empty state of a table that has no rows.',
	},
})

/** Props for {@link TableEmpty}: the `columns` count to span, optional placeholder `children`, and the native `<tbody>` attributes. */
export type TableEmptyProps = ComponentProps<'tbody'> & {
	/** The number of columns in the table. The cell of the empty row spans all of them. */
	columns: number
	/**
	 * The content of the empty row.
	 * @defaultValue A soft {@link Alert} at full width, with the title "No items"
	 * in the language of the reader.
	 */
	children?: ReactNode
}

/** @internal A default empty-state alert for {@link TableEmpty}. */
const TableEmptyAlert = () => (
	<Alert variant="soft" title={<IntlMessage message={messages.noItems} />} className="w-full" />
)

/**
 * Empty-state body for a {@link Table}: a single row whose cell spans all
 * `columns` and shows the empty message. Render in place of {@link TableBody}
 * when there are no rows.
 *
 * @remarks Static leaf: renders in React Server Components.
 */
export function TableEmpty({ columns, children, ...props }: TableEmptyProps) {
	// The default resolves in the body. The React Compiler cannot compile a JSX
	// default in a parameter.
	const content = children === undefined ? <TableEmptyAlert /> : children

	return (
		<TableBody {...props}>
			<TableRow>
				<TableCell colSpan={columns} className={k().empty}>
					{content}
				</TableCell>
			</TableRow>
		</TableBody>
	)
}
