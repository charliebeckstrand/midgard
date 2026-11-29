import type { KeyboardEvent, ReactNode, Ref, RefObject } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { k } from '../../recipes/kata/calendar'
import { Button } from '../button'
import { CalendarToolbar } from './calendar-toolbar'

/**
 * One `role="option"` cell in a picker grid (a month or a year). `selected`
 * marks the active choice; `current` marks today's month/year for the
 * `aria-current` ring.
 */
export type CalendarPickerGridCell = {
	key: string | number
	label: ReactNode
	selected: boolean
	current: boolean
	/** Marks a year that the calendar cannot show. */
	disabled?: boolean
	onSelect: () => void
}

/** Props for {@link CalendarPickerGrid}. @internal */
export type CalendarPickerGridProps = {
	headerRef: RefObject<HTMLDivElement | null>
	gridRef: Ref<HTMLDivElement>
	onHeaderKeyDown: (event: KeyboardEvent<HTMLElement>) => void
	onGridKeyDown: (event: KeyboardEvent<HTMLElement>) => void
	prevLabel: string
	nextLabel: string
	centerLabel: ReactNode
	onPrev: () => void
	onNext: () => void
	onCenter: () => void
	gridLabel: string
	cells: CalendarPickerGridCell[]
	/** Renders cells full-width (`block`); the month grid sets this, the year grid does not. */
	cellBlock?: boolean
}

/**
 * View-agnostic picker layout: a {@link CalendarToolbar} row (prev / center /
 * next) over a `role="listbox"` cell grid. Both the month and year views render
 * through it; the caller supplies labels, handlers, and cells per view.
 *
 * @internal
 */
export function CalendarPickerGrid({
	headerRef,
	gridRef,
	onHeaderKeyDown,
	onGridKeyDown,
	prevLabel,
	nextLabel,
	centerLabel,
	onPrev,
	onNext,
	onCenter,
	gridLabel,
	cells,
	cellBlock = false,
}: CalendarPickerGridProps) {
	return (
		<>
			<CalendarToolbar
				toolbarRef={headerRef}
				onKeyDown={onHeaderKeyDown}
				prevLabel={prevLabel}
				nextLabel={nextLabel}
				onPrev={onPrev}
				onNext={onNext}
			>
				{/* A step of the view writes no field, so a locked scope leaves it live. */}
				<Button lockable={false} type="button" variant="plain" onClick={onCenter}>
					{centerLabel}
				</Button>
			</CalendarToolbar>
			<div
				ref={gridRef}
				role="listbox"
				aria-label={gridLabel}
				onKeyDown={onGridKeyDown}
				className={k().picker.grid}
			>
				{cells.map((cell) => (
					<Button
						// A month or a year of the picker moves the view and writes no field.
						lockable={false}
						type="button"
						key={cell.key}
						role="option"
						aria-selected={cell.selected}
						aria-current={cell.current ? 'date' : undefined}
						variant={cell.selected ? 'solid' : 'plain'}
						data-selected={dataAttr(cell.selected)}
						disabled={cell.disabled}
						onClick={cell.onSelect}
						className={cn(
							cellBlock && 'w-full',
							cell.current && !cell.selected && k().picker.current,
						)}
					>
						{cell.label}
					</Button>
				))}
			</div>
		</>
	)
}
