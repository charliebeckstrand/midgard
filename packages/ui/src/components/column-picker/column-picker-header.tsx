'use client'

import type { CompositionEvent, ReactNode, Ref } from 'react'
import { Fragment } from 'react'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { TouchTarget } from '../../primitives/touch'
import { k } from '../../recipes/kata/column-picker'
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbSeparator } from '../breadcrumb'
import { Button } from '../button'
import type { HeadingLevel } from '../heading'
import { SearchInput } from '../search-input'
import { columnPickerMessages as messages } from './column-picker-messages'

/**
 * A crumb of the narrow layout: the heading of a column before the one on
 * screen, and the press that shows that column again.
 *
 * @internal
 */
export type ColumnPickerCrumb = {
	level: number
	title: ReactNode
	onSelect: () => void
}

/**
 * Props for {@link ColumnPickerHeader}.
 *
 * @internal
 */
type ColumnPickerHeaderProps = {
	headingId: string
	titleLevel: HeadingLevel
	title: ReactNode
	count: ReactNode
	/** Narrow layout only: a crumb for each column before this one. */
	trail?: readonly ColumnPickerCrumb[]
	query: string
	onQueryChange: (query: string) => void
	/** An input method starts to compose text in the search. */
	onCompositionStart: () => void
	/** An input method commits its text to the search. */
	onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => void
	ref: Ref<HTMLDivElement>
	searchLabel: string
	searchPlaceholder: string
	/** Id of the list the search filters. */
	listId: string
	/** Shows the search box. */
	search: boolean
	/** Nothing to search yet (loading, or waiting for a parent). */
	searchDisabled: boolean
	/** Shows Select all and Deselect all. */
	selectAll: boolean
	/** No enabled row to check. */
	selectAllDisabled: boolean
	/** No enabled row to uncheck. */
	deselectAllDisabled: boolean
	onSelectAll: () => void
	onDeselectAll: () => void
}

/**
 * A {@link ColumnPicker} column's header strip: the heading and count, the
 * column's search, and Select all / Deselect all. In the narrow layout, the
 * heading is the last crumb of a trail, and a press on an earlier crumb shows
 * its column again.
 *
 * @internal
 */
export function ColumnPickerHeader({
	headingId,
	titleLevel,
	title,
	count,
	trail,
	query,
	onQueryChange,
	onCompositionStart,
	onCompositionEnd,
	ref,
	searchLabel,
	searchPlaceholder,
	listId,
	search,
	searchDisabled,
	selectAll,
	selectAllDisabled,
	deselectAllDisabled,
	onSelectAll,
	onDeselectAll,
}: ColumnPickerHeaderProps) {
	const intl = useIntl()

	const HeadingTag = `h${titleLevel}` as const

	const crumbs = trail !== undefined && trail.length > 0

	const heading = (
		<HeadingTag
			id={headingId}
			data-slot="column-picker-title"
			aria-current={crumbs ? 'location' : undefined}
			className={cn(k.column.title)}
		>
			{title}
		</HeadingTag>
	)

	const countText = count != null && (
		<span data-slot="column-picker-count" className={cn(k.column.count)}>
			{count}
		</span>
	)

	return (
		<div ref={ref} data-slot="column-picker-header" className={cn(k.column.header)}>
			{crumbs ? (
				<Breadcrumb
					aria-label={intl.formatMessage(messages.trail)}
					className={cn(k.column.titleRow)}
				>
					<BreadcrumbList className={cn(k.column.trail)}>
						{trail.map((crumb) => (
							<Fragment key={crumb.level}>
								<BreadcrumbItem>
									<button
										type="button"
										data-slot="column-picker-crumb"
										className={cn(k.column.crumb)}
										onClick={crumb.onSelect}
									>
										<TouchTarget>{crumb.title}</TouchTarget>
									</button>
								</BreadcrumbItem>
								<BreadcrumbSeparator />
							</Fragment>
						))}
						<BreadcrumbItem className={cn(k.column.current)}>{heading}</BreadcrumbItem>
					</BreadcrumbList>
					{countText}
				</Breadcrumb>
			) : (
				<div className={cn(k.column.titleRow)}>
					{heading}
					{countText}
				</div>
			)}
			{search && (
				<SearchInput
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
			)}
			{selectAll && (
				<div data-slot="column-picker-actions" className={cn(k.column.actions)}>
					<Button
						type="button"
						variant="plain"
						color="blue"
						size="sm"
						disabled={selectAllDisabled}
						onClick={onSelectAll}
					>
						{intl.formatMessage(messages.selectAll)}
					</Button>
					<Button
						type="button"
						variant="plain"
						size="sm"
						disabled={deselectAllDisabled}
						onClick={onDeselectAll}
					>
						{intl.formatMessage(messages.deselectAll)}
					</Button>
				</div>
			)}
		</div>
	)
}
