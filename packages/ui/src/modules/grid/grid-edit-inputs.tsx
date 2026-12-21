'use client'

import type { KeyboardEvent } from 'react'
import { Input } from '../../components/input'
import { Listbox, ListboxLabel, ListboxOption } from '../../components/listbox'
import { NumberInput } from '../../components/number-input'
import { ariaAttr } from '../../core/aria-attr'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/grid'
import { isComposing } from '../../utilities/is-composing'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import type { EditorKind } from './engine/grid-edit/utilities'
import { gridMessages } from './engine/grid-messages'
import type { GridEditCell } from './grid-editing-types'

/**
 * Shared props for an internal inline editor: the typed `draft`, the staging and
 * cancel callbacks, and the accessible label. None of these grabs focus on
 * mount. Under row scope a whole row's editors mount at once, and the user
 * clicks or tabs into the cell to edit it. A cell-scoped session mounts the one
 * editor it entered and focuses it from the editing layer, not from here.
 *
 * @internal
 */
export type GridEditInputProps = {
	draft: unknown
	onValueChange: (next: unknown) => void
	/**
	 * Stage a final value when one is given, and settle the cell. Where a
	 * cell-scoped session holds the cell, this also commits it, as F2 does.
	 * Everywhere else it only stages, as {@link GridEditInputProps.onValueChange}
	 * does. A choice editor calls it with no value as its panel closes.
	 */
	commit: (next: unknown) => void
	/** Revert this cell to the row's current value (Escape). */
	cancel: () => void
	ariaLabel: string
	/** The cell's current validation error, if any: marks the editor invalid. */
	error?: string | null
	/** Id of the error-message element, linked from the editor via `aria-describedby`. */
	errorId?: string
	/** Marks the editor `aria-required` (the programmatic cue; enforcement stays with `validate`). */
	required?: boolean
	/**
	 * Whether the grid owns the edit session (`session: 'managed'`). A
	 * grid-owned session handles its keys on the grid table's key surface, so the
	 * editor lets them bubble past it. Under a consumer-owned session the editor
	 * keeps Escape, which reverts this cell, and nothing saves on Enter.
	 */
	managed: boolean
	/**
	 * Whether the editor can hold no value, as in the new-row slot. The yes/no
	 * editor then shows the listbox placeholder until the user picks. A choice
	 * that the user did not make would add nothing, so it must not show.
	 * Elsewhere a cell with no `true` value shows No.
	 */
	unset?: boolean
	/**
	 * Whether an entry on the cell mounted the editor. The yes/no editor then
	 * opens its panel, which takes the focus that the entry gives the editor.
	 */
	entered?: boolean
}

/**
 * Escape reverts the cell under a consumer-owned session. A grid-owned session
 * handles its keys once on the grid `<table>`'s key surface (see
 * `useGridEditing`'s `sessionKeys`). Every editor therefore inherits them: these
 * inferred inputs, the listbox, and an `editCell` slot. The keys bubble past the
 * editor here. Staging is live, so there is no per-cell commit key. Escape that
 * an input method composes belongs to the method, and Escape with Ctrl, Cmd, or
 * Alt is a shortcut, so neither reverts the cell.
 *
 * @internal
 */
const editorKeys =
	({ cancel, managed }: Pick<GridEditInputProps, 'cancel' | 'managed'>) =>
	(event: KeyboardEvent<HTMLElement>) => {
		if (event.key !== 'Escape' || managed) return

		if (isComposing(event) || hasBrowserModifier(event)) return

		event.preventDefault()

		cancel()
	}

/** Text editor for string cells, backed by the `Input` component. @internal */
function GridTextEditInput({
	draft,
	onValueChange,
	cancel,
	ariaLabel,
	error,
	errorId,
	required,
	managed,
}: GridEditInputProps) {
	const value = draft == null ? '' : String(draft)

	return (
		<Input
			data-slot="grid-edit-input"
			aria-label={ariaLabel}
			aria-required={ariaAttr(required)}
			invalid={error != null || undefined}
			aria-describedby={error != null ? errorId : undefined}
			className={k.edit.input}
			value={value}
			onChange={(event) => onValueChange(event.target.value)}
			onKeyDown={editorKeys({ cancel, managed })}
		/>
	)
}

/**
 * Number editor for numeric cells, backed by `NumberInput`. It does not round on blur, so
 * a cell commits the value as typed. @internal
 */
function GridNumberEditInput({
	draft,
	onValueChange,
	cancel,
	ariaLabel,
	error,
	errorId,
	required,
	managed,
}: GridEditInputProps) {
	return (
		<NumberInput
			data-slot="grid-edit-number-input"
			aria-label={ariaLabel}
			aria-required={ariaAttr(required)}
			invalid={error != null || undefined}
			aria-describedby={error != null ? errorId : undefined}
			className={k.edit.input}
			value={typeof draft === 'number' ? draft : null}
			round={false}
			onValueChange={(next) => onValueChange(next ?? undefined)}
			onKeyDown={editorKeys({ cancel, managed })}
		/>
	)
}

const BOOLEAN_OPTIONS = [
	{ value: 'true', label: gridMessages.yes },
	{ value: 'false', label: gridMessages.no },
]

/**
 * Boolean editor for true/false cells, a yes/no `Listbox`. The commit key stays
 * off it, because Enter belongs to the listbox's own open/select interaction.
 * The grid table's key surface leaves Enter on a button to that button, so the
 * trigger keeps it. A grid-owned session therefore saves from a sibling
 * text/number editor, or the consumer's save affordance. Under `scope: 'cell'`
 * there is no sibling, because the session mounts this editor alone. Tab is
 * then the keyboard commit (WCAG 2.1.1). Tab past the last control of the
 * cell commits the cell and moves the session to the next cell.
 *
 * A pick stages the value, and the close of the panel commits the cell, as in
 * a spreadsheet: where a cell-scoped session holds the cell, the cell commits
 * and the cursor stays on the cell. A close with no pick, such as a press
 * outside the panel or Escape, commits the value that the cell shows, so the
 * edit ends with no change. Under row scope the close only stages, because
 * the row commits as one. An entry on the cell opens the panel, which saves
 * the user a press. Tab in the open panel closes it, and then acts as Tab on
 * the trigger. Escape on the closed trigger works as in the other editors. A
 * grid-owned session takes it on the grid table's key surface. Under a
 * consumer-owned session, it reverts the cell.
 * @internal
 */
function GridBooleanEditInput({
	draft,
	onValueChange,
	commit,
	cancel,
	ariaLabel,
	error,
	errorId,
	required,
	managed,
	unset,
	entered,
}: GridEditInputProps) {
	const intl = useIntl()

	// `null` keeps the listbox controlled with no selection, so it shows its
	// placeholder (CONVENTIONS §7.3).
	const blank = unset && typeof draft !== 'boolean'

	const picked = draft === true ? 'true' : 'false'

	const value = blank ? null : picked

	return (
		<Listbox<string>
			data-slot="grid-edit-boolean-input"
			aria-label={ariaLabel}
			required={required}
			invalid={error != null || undefined}
			aria-describedby={error != null ? errorId : undefined}
			className={k.edit.input}
			value={value}
			defaultOpen={entered}
			onValueChange={(next) => {
				if (next !== null) onValueChange(next === 'true')
			}}
			onOpenChange={(open) => {
				if (!open) commit(undefined)
			}}
			onKeyDown={editorKeys({ cancel, managed })}
			displayValue={(option) => {
				const label = BOOLEAN_OPTIONS.find((candidate) => candidate.value === option)?.label

				return label ? intl.formatMessage(label) : ''
			}}
		>
			{BOOLEAN_OPTIONS.map((option) => (
				<ListboxOption key={option.value} value={option.value}>
					<ListboxLabel>{intl.formatMessage(option.label)}</ListboxLabel>
				</ListboxOption>
			))}
		</Listbox>
	)
}

/**
 * Renders the editor of a cell: the column's {@link GridColumn.editCell} slot,
 * else the inline editor of `kind`. The inferred kind comes from the primitive
 * type of the cell value. That is a yes/no listbox for a boolean, a number
 * input for a number, and a text input otherwise.
 *
 * @remarks The slot gets the props of the inline editor, with `row`. It gets
 * `errorId` only while the cell shows an error. The session keys need no wiring
 * in the slot: Enter and Escape reach the session through the key surface of
 * the grid table, as from each other editor.
 *
 * @internal
 */
export function GridEditInputs<T>({
	kind,
	editCell,
	row,
	...props
}: GridEditInputProps & {
	kind: EditorKind
	/** The column's {@link GridColumn.editCell} slot, which replaces the inline editor. */
	editCell: GridEditCell<T> | undefined
	/** The row that the slot edits. */
	row: T
}) {
	if (editCell)
		return editCell({
			row,
			value: props.draft,
			onValueChange: props.onValueChange,
			commit: props.commit,
			cancel: props.cancel,
			ariaLabel: props.ariaLabel,
			required: props.required ?? false,
			entered: props.entered ?? false,
			errorId: props.error == null ? undefined : props.errorId,
		})

	if (kind === 'boolean') return <GridBooleanEditInput {...props} />

	if (kind === 'number') return <GridNumberEditInput {...props} />

	return <GridTextEditInput {...props} />
}
