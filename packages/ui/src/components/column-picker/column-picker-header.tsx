'use client'

import { ChevronLeft } from 'lucide-react'
import type { CompositionEvent, ReactNode, Ref } from 'react'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/column-picker'
import { Button } from '../button'
import type { HeadingLevel } from '../heading'
import { Icon } from '../icon'
import { SearchInput } from '../search-input'
import { columnPickerMessages as messages } from './column-picker-messages'

/**
 * Props for {@link ColumnPickerHeader}.
 *
 * @internal
 */
type ColumnPickerHeaderProps = {
	headingId: string
	headingLevel: HeadingLevel
	title: ReactNode
	count: ReactNode
	/** Narrow layout only: return to the previous column. */
	onBack?: () => void
	backLabel?: string
	query: string
	onQueryChange: (query: string) => void
	/** An input method starts to compose text in the search. */
	onCompositionStart: () => void
	/** An input method commits its text to the search. */
	onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => void
	searchRef: Ref<HTMLInputElement>
	searchLabel: string
	searchPlaceholder: string
	/** Id of the list the search filters. */
	listId: string
	/** Nothing to search yet (loading, or waiting for a parent). */
	searchDisabled: boolean
	/** No enabled rows to act on: none listed, or every listed row is disabled. */
	actionsDisabled: boolean
	onSelectAll: () => void
	onDeselectAll: () => void
}

/**
 * A {@link ColumnPicker} column's header strip: optional back button, heading
 * and count, the column's search, and Select all / Deselect all.
 *
 * @internal
 */
export function ColumnPickerHeader({
	headingId,
	headingLevel,
	title,
	count,
	onBack,
	backLabel,
	query,
	onQueryChange,
	onCompositionStart,
	onCompositionEnd,
	searchRef,
	searchLabel,
	searchPlaceholder,
	listId,
	searchDisabled,
	actionsDisabled,
	onSelectAll,
	onDeselectAll,
}: ColumnPickerHeaderProps) {
	const intl = useIntl()

	const HeadingTag = `h${headingLevel}` as const

	return (
		<div data-slot="column-picker-header" className={cn(k.column.header)}>
			{onBack && (
				<Button type="button" variant="plain" size="sm" className={k.column.back} onClick={onBack}>
					<Icon icon={ChevronLeft} mirror />
					{backLabel}
				</Button>
			)}
			<div className={cn(k.column.titleRow)}>
				<HeadingTag id={headingId} data-slot="column-picker-title" className={cn(k.column.title)}>
					{title}
				</HeadingTag>
				{count != null && (
					<span data-slot="column-picker-count" className={cn(k.column.count)}>
						{count}
					</span>
				)}
			</div>
			<SearchInput
				ref={searchRef}
				size="sm"
				value={query}
				onValueChange={onQueryChange}
				onCompositionStart={onCompositionStart}
				onCompositionEnd={onCompositionEnd}
				placeholder={searchPlaceholder}
				aria-label={searchLabel}
				aria-controls={listId}
				disabled={searchDisabled}
			/>
			<div data-slot="column-picker-actions" className={cn(k.column.actions)}>
				<Button
					type="button"
					variant="plain"
					color="blue"
					size="sm"
					disabled={actionsDisabled}
					onClick={onSelectAll}
				>
					{intl.formatMessage(messages.selectAll)}
				</Button>
				<Button
					type="button"
					variant="plain"
					size="sm"
					disabled={actionsDisabled}
					onClick={onDeselectAll}
				>
					{intl.formatMessage(messages.deselectAll)}
				</Button>
			</div>
		</div>
	)
}
