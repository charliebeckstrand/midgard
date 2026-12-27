'use client'

import type { KeyboardEvent } from 'react'
import { useId, useMemo, useState } from 'react'
import { Button } from '../../components/button'
import { List, ListItem, ListLabel } from '../../components/list'
import { SearchInput } from '../../components/search-input'
import { foldText } from '../../core/fold-text'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import { useDeferredQueryValue } from '../../primitives/query/use-query-value'
import { k } from '../../recipes/kata/grid-column-filter-checklist'
import { isComposing } from '../../utilities/is-composing'
import { toggleItem } from '../../utilities/toggle-item'
import type { QueryField, QueryGroup } from '../query/engine/types'
import type { GridFilterChoice } from './engine/grid-filter/choices'
import { checkedValues, choicesQuery } from './engine/grid-filter/choices'
import { gridMessages } from './engine/grid-messages'
import { GridCheckboxRow } from './grid-checkbox-row'

/** Props for {@link GridColumnFilterChecklist}. @internal */
type GridColumnFilterChecklistProps = {
	/** The column name, which names the list. */
	label: string
	/** The field of the column, which each rule names. */
	field: QueryField
	/** The values that the list offers, in order. */
	choices: readonly GridFilterChoice[]
	/** The query that the checklist edits. */
	draft: QueryGroup
	onDraftChange: (draft: QueryGroup) => void
}

/** Stops Enter in the search field, so that a search does not apply the filter. @internal */
function holdSubmit(event: KeyboardEvent) {
	if (event.key === 'Enter' && !isComposing(event)) event.preventDefault()
}

/**
 * The body of the filter sheet of a `select` column: a checkbox for each value,
 * with the number of its rows, under a search field. The checked values make
 * one `in` rule ({@link choicesQuery}).
 *
 * @remarks The search changes only which values show. A checked value that the
 * search hides stays checked, and the summary counts it.
 *
 * @internal
 */
export function GridColumnFilterChecklist({
	label,
	field,
	choices,
	draft,
	onDraftChange,
}: GridColumnFilterChecklistProps) {
	const intl = useIntl()

	const id = useId()

	const [search, setSearch] = useState('')

	// The field echoes each keystroke at once, and the list settles behind it.
	const needle = foldText(useDeferredQueryValue(search).trim())

	const shown = useMemo(
		() => choices.filter((choice) => foldText(choice.label).includes(needle)),
		[choices, needle],
	)

	const values = useMemo(() => choices.map((choice) => choice.value), [choices])

	const checked = useMemo(() => new Set(checkedValues(draft, values)), [draft, values])

	// The rule lists its values in the order of the choices, not of the presses.
	function toggle(value: string) {
		const next = toggleItem(checked, value)

		onDraftChange(
			choicesQuery(
				field,
				values.filter((entry) => next.has(entry)),
			),
		)
	}

	const slots = k()

	const findValue = intl.formatMessage(gridMessages.findValue)

	return (
		<div data-slot="grid-column-filter-checklist" className={slots.base}>
			<SearchInput
				value={search}
				onValueChange={setSearch}
				onKeyDown={holdSubmit}
				placeholder={findValue}
				aria-label={findValue}
			/>

			<div className={slots.summary}>
				<output className={slots.status}>
					{intl.formatMessage(gridMessages.valuesSelected, {
						selected: checked.size,
						total: choices.length,
					})}
				</output>

				<Button
					type="button"
					variant="plain"
					size="sm"
					onClick={() => onDraftChange(choicesQuery(field, []))}
				>
					{intl.formatMessage(intlMessages.clear)}
				</Button>
			</div>

			{shown.length === 0 ? (
				<output className={slots.empty}>{intl.formatMessage(intlMessages.noResults)}</output>
			) : (
				<List
					items={shown}
					getKey={(choice) => choice.value}
					keepFocusOnRemove
					variant="bare"
					aria-label={label}
					className={slots.list}
				>
					{({ value, label: name, count, content }, index) => {
						const countId = `${id}-${index}`

						return (
							<ListItem
								className={slots.row}
								suffix={
									count !== undefined && (
										<span id={countId} className={slots.count}>
											<span aria-hidden="true">{intl.formatNumber(count)}</span>
											<span className="sr-only">
												{intl.formatMessage(gridMessages.rowCount, { rows: count })}
											</span>
										</span>
									)
								}
							>
								<GridCheckboxRow
									// The cell can hold a link or a button, which must not act here. The
									// checkbox takes its name from the text.
									label={
										<ListLabel inert className={slots.label}>
											{content?.() ?? name}
										</ListLabel>
									}
									checked={checked.has(value)}
									onChange={() => toggle(value)}
									aria-label={name}
									aria-describedby={count === undefined ? undefined : countId}
								/>
							</ListItem>
						)
					}}
				</List>
			)}
		</div>
	)
}
