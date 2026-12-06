'use client'

import { ChevronRight } from 'lucide-react'
import type { MouseEvent, ReactNode } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { Mark } from '../../primitives/mark'
import { k } from '../../recipes/kata/column-picker'
import { Checkbox } from '../checkbox'
import { Icon } from '../icon'
import type { ColumnPickerCheckState } from './types'

/**
 * Props for {@link ColumnPickerRow}.
 *
 * @internal
 */
type ColumnPickerRowProps = {
	/** Prefix for the row's element ids; unique per row. */
	id: string
	/** Position in the column's filtered rows; read back by the column's delegated handlers. */
	index: number
	label: string
	meta: ReactNode
	state: ColumnPickerCheckState
	disabled: boolean
	/** The row is opened into the next column. */
	current: boolean
	/** The row can be opened. */
	openable: boolean
	/** The row holds the column's single Tab stop. */
	tabbable: boolean
	/** Id of the column the row opens into, while that column is on screen. */
	controls: string | undefined
	height: number
	onCheckedChange: (checked: boolean) => void
}

// The label button is a pointer target only: keyboard users open a row from
// its checkbox (Enter / ArrowRight), so a press must not pull focus off the
// checkbox that holds the column's Tab stop.
const keepFocus = (event: MouseEvent) => event.preventDefault()

/**
 * One checkable row of a {@link ColumnPicker} column: a {@link Checkbox} (the
 * row's focus target), its label, optional meta, and a chevron when the row
 * opens into the next column. An openable row's label is a button with
 * `aria-expanded`; a leaf row's label is the checkbox's `<label>`. The label
 * stretches over the whole row except the checkbox, so a click on the padding,
 * the meta or the chevron goes to the label.
 *
 * An unavailable checkbox is `aria-disabled` rather than `disabled`, so it
 * stays focusable and its row can still be opened from the keyboard.
 *
 * @internal
 */
export function ColumnPickerRow({
	id,
	index,
	label,
	meta,
	state,
	disabled,
	current,
	openable,
	tabbable,
	controls,
	height,
	onCheckedChange,
}: ColumnPickerRowProps) {
	const checkboxId = `${id}-checkbox`

	const labelId = `${id}-label`

	return (
		<div
			data-slot="column-picker-row"
			data-index={index}
			data-current={dataAttr(current)}
			data-disabled={dataAttr(disabled)}
			className={cn(k.row.base)}
			style={{ height }}
		>
			{current && <Mark className={cn(k.row.mark)} />}
			<span data-slot="column-picker-check" className={cn(k.row.check)}>
				<Checkbox
					id={checkboxId}
					size="sm"
					color="blue"
					className={cn(k.row.checkbox)}
					checked={state === 'checked'}
					indeterminate={state === 'indeterminate'}
					aria-disabled={ariaAttr(disabled)}
					aria-labelledby={labelId}
					tabIndex={tabbable ? 0 : -1}
					onChange={() => {
						if (!disabled) onCheckedChange(state !== 'checked')
					}}
				/>
			</span>
			{openable ? (
				<button
					type="button"
					id={labelId}
					tabIndex={-1}
					aria-expanded={current}
					aria-controls={current ? controls : undefined}
					className={cn(k.row.label)}
					onMouseDown={keepFocus}
				>
					{label}
				</button>
			) : (
				<label id={labelId} htmlFor={checkboxId} className={cn(k.row.label, k.row.leaf)}>
					{label}
				</label>
			)}
			{meta != null && meta !== false && (
				<span data-slot="column-picker-row-meta" className={cn(k.row.meta)}>
					{meta}
				</span>
			)}
			{openable && <Icon icon={ChevronRight} mirror size="sm" className={cn(k.row.chevron)} />}
		</div>
	)
}
