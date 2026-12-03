'use client'

import type {
	FocusEventHandler,
	KeyboardEventHandler,
	MouseEventHandler,
	PointerEventHandler,
	ReactNode,
	Ref,
} from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/column-picker'
import { CheckboxSkeleton } from '../checkbox'
import { TextSkeleton } from '../text'

/**
 * Props for {@link ColumnPickerList}.
 *
 * @internal
 */
type ColumnPickerListProps = {
	ref: Ref<HTMLDivElement>
	id: string
	headingId: string
	/** Renders skeleton rows instead of `children`. */
	loading: boolean
	/** Renders this message instead of `children` (prompt, empty, no matches). */
	message: ReactNode
	rowHeight: number
	/** Virtualized spacer heights standing in for the rows outside the window. */
	topSpacer: number
	bottomSpacer: number
	onKeyDown: KeyboardEventHandler<HTMLDivElement>
	onClick: MouseEventHandler<HTMLDivElement>
	onFocus: FocusEventHandler<HTMLDivElement>
	onBlur: FocusEventHandler<HTMLDivElement>
	onPointerDown: PointerEventHandler<HTMLDivElement>
	/**
	 * `0` while the list itself holds the column's Tab stop (the active row is
	 * windowed out of a virtualized list, so no row can); `-1` while
	 * virtualized otherwise, so the list can keep focus a row hands back as it
	 * scrolls out.
	 */
	tabIndex: 0 | -1 | undefined
	/** The rendered rows. */
	children: ReactNode
}

/** Skeleton rows shown while a column loads. */
const SKELETON_ROWS = 6

/**
 * A {@link ColumnPicker} column's scrolling list: a `role="group"` named by
 * the column heading, holding the rows (between virtualization spacers), the
 * loading skeleton, or a message. It is also the virtualizer's scroll element
 * and the target of the column's delegated key, click and focus handlers.
 *
 * @internal
 */
export function ColumnPickerList({
	ref,
	id,
	headingId,
	loading,
	message,
	rowHeight,
	topSpacer,
	bottomSpacer,
	onKeyDown,
	onClick,
	onFocus,
	onBlur,
	onPointerDown,
	tabIndex,
	children,
}: ColumnPickerListProps) {
	let content: ReactNode = children

	if (loading) {
		content = Array.from({ length: SKELETON_ROWS }, (_, index) => (
			<div
				// biome-ignore lint/suspicious/noArrayIndexKey: fixed, contentless placeholders
				key={index}
				data-slot="column-picker-skeleton"
				className={cn(k.column.skeleton)}
				style={{ height: rowHeight }}
			>
				<CheckboxSkeleton />
				<TextSkeleton className={k.column.skeletonText} />
			</div>
		))
	} else if (message != null) {
		content = (
			<div data-slot="column-picker-empty" className={cn(k.column.empty)}>
				{message}
			</div>
		)
	}

	return (
		// biome-ignore lint/a11y/useSemanticElements: a <fieldset> would bring form-field layout quirks to a virtualized scroll container; a named role="group" groups the column's checkboxes
		<div
			ref={ref}
			id={id}
			role="group"
			aria-labelledby={headingId}
			aria-busy={ariaAttr(loading)}
			data-slot="column-picker-list"
			className={cn(k.column.list)}
			onKeyDown={onKeyDown}
			onClick={onClick}
			onFocus={onFocus}
			onBlur={onBlur}
			onPointerDown={onPointerDown}
			tabIndex={tabIndex}
		>
			{topSpacer > 0 && <div data-slot="column-picker-spacer" style={{ height: topSpacer }} />}
			{content}
			{bottomSpacer > 0 && (
				<div data-slot="column-picker-spacer" style={{ height: bottomSpacer }} />
			)}
		</div>
	)
}
