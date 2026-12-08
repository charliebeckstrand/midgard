import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { useHasHover } from 'ui/hooks'
import { IconButton } from 'ui/icon-button'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import type { GridCellChange, GridColumn, GridEditCellContext } from 'ui/modules/grid'
import { Flex } from 'ui/structure/flex'
import { Tooltip, TooltipContent, TooltipTrigger } from 'ui/tooltip'
import type { Role } from '../../../../data/people.ts'
import { roles } from '../../../../data/people.ts'
import { StatusBadge, people } from '../data.tsx'

export type Person = { id: number; name: string; email: string; role: Role; active: boolean }

// The first four people of the page. The status is a yes or no value, so the
// grid gives the Active column a yes or no editor.
export const initialPeople: Person[] = people
	.slice(0, 4)
	.map(({ id, name, email, role, status }) => ({
		id,
		name,
		email,
		role,
		active: status === 'active',
	}))

/**
 * Applies the saved changes to the rows. Each change sets the field of its
 * column on the row of its key.
 */
export function applyChanges(rows: Person[], changes: GridCellChange[]): Person[] {
	const patches = new Map<string | number, Record<string, unknown>>()

	for (const change of changes) {
		const field = personFields.get(change.columnId)

		if (field === undefined) continue

		patches.set(change.rowKey, { ...patches.get(change.rowKey), [field]: change.value })
	}

	return rows.map((row) => {
		const patch = patches.get(row.id)

		return patch ? { ...row, ...patch } : row
	})
}

/**
 * A button with a tooltip that tells how to edit the grid. A hover opens the
 * tooltip on a device with a mouse. A press opens it on a touch screen.
 */
export function EditHelp({ label, children }: { label: string; children: ReactNode }) {
	const trigger = useHasHover() ? 'hover' : 'click'

	return (
		<Flex justify="end">
			<Tooltip placement="left" trigger={trigger}>
				<TooltipTrigger>
					<IconButton aria-label={label} icon={<Info />} />
				</TooltipTrigger>
				<TooltipContent>{children}</TooltipContent>
			</Tooltip>
		</Flex>
	)
}

/**
 * An editor for the `editCell` slot of a column: a listbox of options. A pick
 * stages the option, and the close of the options goes to `commit`. Under cell
 * scope, that commits the cell, as in a spreadsheet. A close with no pick ends
 * the edit with the value unchanged. Under row scope, the save of the row
 * commits the option. An entry on the cell opens the options.
 */
export function CellListbox({
	value,
	options,
	onValueUpdate,
	commit,
	ariaLabel,
	entered,
}: {
	value: string
	options: { label: string; value: string }[]
	onValueUpdate: GridEditCellContext<unknown>['onValueUpdate']
	commit: GridEditCellContext<unknown>['commit']
	ariaLabel: string
	entered: boolean
}) {
	return (
		<Listbox<string>
			aria-label={ariaLabel}
			defaultOpen={entered}
			value={value || null}
			onValueChange={(next) => onValueUpdate(next ?? '')}
			onOpenChange={(open) => {
				if (!open) commit()
			}}
			displayValue={(key) => options.find((option) => option.value === key)?.label ?? key}
		>
			{options.map((option) => (
				<ListboxOption key={option.value} value={option.value}>
					<ListboxLabel>{option.label}</ListboxLabel>
				</ListboxOption>
			))}
		</Listbox>
	)
}

const roleOptions = Object.entries(roles).map(([value, label]) => ({ label, value }))

// The role of a pasted text. A copy of a Role cell gives the shown word, so a
// paste of that word gives the key of its role. A key or other text gives
// itself.
function parseRole(text: string): string {
	const word = text.trim()

	return roleOptions.find((option) => option.label === word)?.value ?? word
}

// Name and Email get a text editor, and Active gets a yes or no listbox, from
// the type of the value. Role gets a listbox of its own, and sorts and copies
// by the shown word.
export const personColumns: GridColumn<Person>[] = [
	{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
	{ id: 'email', title: 'Email', field: 'email', cell: (row) => row.email },
	{
		id: 'role',
		title: 'Role',
		field: 'role',
		cell: (row) => roles[row.role],
		value: (row) => roles[row.role],
		parse: parseRole,
		editCell: (context) => (
			<CellListbox
				value={String(context.value ?? '')}
				options={roleOptions}
				onValueUpdate={context.onValueUpdate}
				commit={context.commit}
				ariaLabel={context.ariaLabel}
				entered={context.entered}
			/>
		),
	},
	{
		id: 'active',
		title: 'Active',
		field: 'active',
		cell: (row) => <StatusBadge status={row.active ? 'active' : 'inactive'} />,
	},
]

// The row field that each column edits, by the id of the column.
const personFields = new Map(personColumns.map((column) => [column.id, column.field]))
