'use client'

import type { SubmitEvent } from 'react'
import { useMemo } from 'react'
import { Button } from '../../components/button'
import { Sheet, SheetBody, SheetFooter, SheetPanel, SheetTitle } from '../../components/sheet'
import { keepFocusOnClosePress } from '../../primitives/focus/focus-press'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import { QueryBuilder } from '../query'
import type { QueryField, QueryGroup } from '../query/engine/types'
import type { GridFilterChoice } from './engine/grid-filter/choices'
import { gridMessages } from './engine/grid-messages'
import { GridColumnFilterChecklist } from './grid-column-filter-checklist'
import { GridOverlayDensity } from './grid-region'

/** Props for {@link GridColumnFilterSheet}. @internal */
type GridColumnFilterSheetProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** The column name, which the title and the dialog name quote. */
	label: string
	/** The one field of the column. */
	field: QueryField
	/** The values of a `select` column, which the sheet lists in place of the query builder. */
	choices: readonly GridFilterChoice[] | null
	/** The query that the sheet edits. Nothing reaches the grid until Apply. */
	draft: QueryGroup
	onDraftChange: (draft: QueryGroup) => void
	/** Settles the draft onto the grid. Apply and Enter in a control call it. */
	onApply: () => void
}

/**
 * The sheet of {@link GridColumnFilterButton}: a
 * {@link GridColumnFilterChecklist} for a `select` column, else a single-field
 * {@link QueryBuilder}, with Cancel and Apply. The button owns the draft and the
 * open state.
 *
 * It is a module of its own because the query builder carries the date picker
 * and the calendar. The button loads it on the first open, so a grid that
 * nobody filters does not ship that code.
 *
 * @internal
 */
export function GridColumnFilterSheet({
	open,
	onOpenChange,
	label,
	field,
	choices,
	draft,
	onDraftChange,
	onApply,
}: GridColumnFilterSheetProps) {
	const intl = useIntl()

	const fields = useMemo(() => [field], [field])

	// The sheet body + footer form a `<form>`, so Enter in any rule input settles
	// the draft: the same commit as the Apply submit button. preventDefault stops
	// the browser's native navigation before applying. React bubbles a submit
	// through the portal, so the submit stops here, and a form around the grid
	// does not submit too.
	function submit(event: SubmitEvent<HTMLFormElement>) {
		event.preventDefault()

		event.stopPropagation()

		onApply()
	}

	const title = intl.formatMessage(gridMessages.filterColumn, { column: label })

	return (
		<GridOverlayDensity>
			<Sheet open={open} onOpenChange={onOpenChange}>
				<SheetPanel aria-label={title}>
					{/* A `contents` form so Enter in a rule input submits (Apply) without
				    imposing a box (the panel's `gap-4` slot rhythm survives the
				    display:contents wrapper). It spans the title too so the body stays a
				    non-first child, keeping its `first:` top padding off. */}
					<form className="contents" onSubmit={submit}>
						{/* The column name is quoted, as the row that opens this sheet quotes
					    it. The name therefore reads as the column being filtered, rather
					    than as part of the title's own wording. The dialog's `aria-label` above
					    carries the same string. */}
						<SheetTitle>{title}</SheetTitle>

						<SheetBody>
							{choices ? (
								<GridColumnFilterChecklist
									label={label}
									field={field}
									choices={choices}
									draft={draft}
									onDraftChange={onDraftChange}
								/>
							) : (
								<QueryBuilder
									fields={fields}
									fieldSelector={false}
									allowGroups={false}
									requireRule
									value={draft}
									onValueChange={onDraftChange}
								/>
							)}
						</SheetBody>

						<SheetFooter>
							<Button
								type="button"
								variant="outline"
								onClick={() => onOpenChange(false)}
								onMouseDown={keepFocusOnClosePress}
							>
								{intl.formatMessage(intlMessages.cancel)}
							</Button>

							<Button type="submit" color="blue">
								{intl.formatMessage(gridMessages.apply)}
							</Button>
						</SheetFooter>
					</form>
				</SheetPanel>
			</Sheet>
		</GridOverlayDensity>
	)
}
