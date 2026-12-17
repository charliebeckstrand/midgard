'use client'

import type { CSSProperties, FocusEvent } from 'react'
import { useCallback, useId, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { FLOOR_PX } from '../../core/touch/floor'
import { useControllable } from '../../hooks/use-controllable'
import { useMediaQuery } from '../../hooks/use-media-query'
import { useResizeObserver } from '../../hooks/use-resize-observer'
import { k } from '../../recipes/kata/column-picker'
import { clientWidthFrom } from '../../utilities/client-width-from'
import { COARSE_POINTER_QUERY } from '../../utilities/media-query'
import { ColumnPickerColumn } from './column-picker-column'
import type { ResolvedColumn } from './column-picker-utilities'
import { columnTitle, matchesLabel, resolveColumns } from './column-picker-utilities'
import type { ColumnPickerProps, ColumnPickerShared } from './types'

const EMPTY_PATH: readonly string[] = []

/**
 * A multi-select in cascade (Miller columns) over a tree of fixed depth: one
 * column per level, side by side. The first column lists `items`; each next
 * column lists the children of the row opened in the column before it.
 * A press on the label of a row opens it; its checkbox selects it.
 *
 * Every column has a heading and count, its own search, Select all / Deselect
 * all over its filtered rows, an optional per-level slot above its list, and
 * skeleton, empty and no-match states. Set `search` or `selectAll` to `false`
 * to remove the search or the two buttons from each column. A column past 100 rows renders only the
 * rows in view, so a level can hold thousands of rows.
 *
 * Selection is controlled and domain-agnostic: the picker renders whatever
 * `getState` / `isDisabled` report and calls `onToggle` / `onToggleMany`.
 * The consumer owns the rules of inheritance. {@link createCascadeSelection}
 * supplies the common "a selected parent covers its descendants" model.
 *
 * Keyboard: each column is one Tab stop on its active row's checkbox.
 * ArrowUp/ArrowDown, Home/End and PageUp/PageDown move within the column,
 * Space toggles, Enter or ArrowRight opens the row and moves into the next
 * column, ArrowLeft returns to the previous one.
 *
 * Pointer: a click anywhere on a row except its checkbox goes to the row's
 * label. A click on the open row closes it and the columns after it.
 * The open row of each column holds a `Mark`, which travels to the next row
 * that opens in that column.
 *
 * Search: a search that hides the open row of its column closes that row and
 * the columns after it. The selection does not change.
 *
 * When the picker itself is narrower than `minColumnWidth` per level, one
 * column shows at a time: a row that opens moves the view to the next column.
 * The heading of the column is the last crumb of a breadcrumb trail, and a
 * press on an earlier crumb shows its column again. A click on the open row
 * opens it again. The open row has no `Mark` in this layout, because the column
 * that it opens is not on screen. The content of the
 * picker does not size it. In a box that sizes to its content, the picker takes
 * the width of its levels at `minColumnWidth`.
 *
 * @remarks Every row renders at exactly `rowHeight` (the virtualizer assumes
 * uniform rows), so labels and meta truncate rather than wrap. On a coarse
 * pointer, a row is at least 44 px tall, so a finger can hit it.
 * @typeParam T - Node type.
 * @see {@link ColumnPickerProps}
 */
export function ColumnPicker<T>({
	items,
	levels,
	getKey,
	getLabel,
	getChildren,
	hasChildren,
	getState,
	isDisabled,
	meta,
	onToggle,
	onToggleMany,
	path: pathProp,
	defaultPath,
	onPathChange,
	matches,
	loading = false,
	search = true,
	selectAll = true,
	rowHeight = 38,
	titleLevel = 3,
	minColumnWidth = 176,
	animate = true,
	className,
	style,
	ref,
	onBlur,
	...props
}: ColumnPickerProps<T>) {
	const id = useId()

	const [pathValue, setPath] = useControllable<readonly string[]>({
		value: pathProp,
		defaultValue: defaultPath ?? [],
		onValueChange: onPathChange && ((next) => onPathChange(next ?? EMPTY_PATH)),
	})

	// On a coarse pointer, the CSS gives each row and each spacer the coarse floor
	// (`--column-picker-pitch`). The window reads the pointer to find the rows in view.
	const coarse = useMediaQuery(COARSE_POINTER_QUERY)

	const rowPitch = coarse ? Math.max(rowHeight, FLOOR_PX) : rowHeight

	const columnsRef = useRef<HTMLDivElement>(null)

	// The picker's own width, not the viewport's, decides the layout: it often
	// sits in a dialog or beside a summary panel. A container query paints the
	// layout of the width (ColumnPickerNarrowStyle). The columns fill the content
	// box of the picker, so their width is the width that the query reads.
	// Unmeasured (0: server render, first paint), the picker renders each column,
	// and the query shows the first.
	const wideWidth = levels.length * minColumnWidth

	const [width, setWidth] = useState(0)

	useResizeObserver(columnsRef, () => setWidth(columnsRef.current?.clientWidth ?? 0))

	const wide = width === 0 || width >= wideWidth

	const [narrowLevel, setNarrowLevel] = useState(0)

	const [focusLevel, setFocusLevel] = useState<number | null>(null)

	const lastLevel = levels.length - 1

	// Stable while `getLabel` is, so a render does not run the search of each column again.
	const defaultMatches = useCallback(
		(node: T, query: string) => matchesLabel(getLabel(node), query),
		[getLabel],
	)

	const openable = (node: T, level: number) =>
		level < lastLevel && (hasChildren?.(node, level) ?? true)

	const shared: ColumnPickerShared<T> = {
		getKey,
		getLabel,
		getState,
		isDisabled,
		meta,
		onToggle,
		onToggleMany,
		hasChildren: openable,
		matches: matches ?? defaultMatches,
		rowHeight: rowPitch,
		titleLevel,
		animate,
		search,
		selectAll,
	}

	const columns = resolveColumns({
		levelCount: levels.length,
		items: loading ? undefined : items,
		path: pathValue ?? EMPTY_PATH,
		getKey,
		getChildren,
		openable,
	})

	// Narrow: the deepest column with something to list caps the one on screen.
	const deepest = columns.reduce((max, column) => (column.awaitingParent ? max : column.level), 0)

	const shownLevel = Math.min(narrowLevel, deepest)

	const view = (node: T, level: number, focusNext: boolean) => {
		const key = getKey(node)

		// The open row opens again with the path after it kept, so a return to it loses nothing.
		setPath((prev = EMPTY_PATH) => (prev[level] === key ? prev : [...prev.slice(0, level), key]))

		if (!openable(node, level)) return

		// Both layouts track the column to show, so a picker that becomes narrow shows the column of the work.
		setNarrowLevel(level + 1)

		// Narrow: the column that has the focus unmounts, so focus follows into the next. A pointer open in the wide
		// layout cancels a request that an earlier key press left open.
		setFocusLevel(focusNext || !wide ? level + 1 : null)
	}

	// A second click on the open row (wide), or a search that hides it (both layouts), closes it and the columns after it.
	const close = (level: number) => {
		setPath((prev = EMPTY_PATH) => prev.slice(0, level))

		setFocusLevel(null)
	}

	// A crumb of the narrow layout and ArrowLeft: show and focus the column of `level`.
	const show = (level: number) => {
		setNarrowLevel(level)

		setFocusLevel(level)
	}

	// A request for focus ends when the focus moves to an element outside the picker, so rows that load later do
	// not take it back. A blur with no next element is also a row that unmounts under focus, so it keeps the request.
	const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
		const next = event.relatedTarget

		if (next instanceof Node && !event.currentTarget.contains(next)) setFocusLevel(null)
	}

	// Narrow: a crumb for each column before the one on screen. A press on a crumb shows its column again.
	const trail = columns.slice(0, shownLevel).flatMap((column) => {
		const config = levels[column.level]

		return config
			? [
					{
						level: column.level,
						title: columnTitle(config, column.parent, getLabel),
						onSelect: () => show(column.level),
					},
				]
			: []
	})

	const renderColumn = (column: ResolvedColumn<T>) => {
		const { level } = column

		const config = levels[level]

		if (!config) return null

		const nextOnScreen = wide && level < lastLevel

		return (
			<ColumnPickerColumn<T>
				// A column with no search box has no query, so a change of `search` mounts the column again and clears it.
				key={`${level}:${column.parent === undefined ? '' : getKey(column.parent)}:${search}`}
				level={level}
				config={config}
				parent={column.parent}
				items={column.items}
				awaitingParent={column.awaitingParent}
				viewedKey={column.viewedKey}
				id={`${id}-c${level}`}
				nextListId={nextOnScreen ? `${id}-c${level + 1}-list` : undefined}
				shared={shared}
				onView={view}
				onClose={close}
				trail={wide ? undefined : trail}
				onFocusPrevious={level > 0 ? () => show(level - 1) : undefined}
				wantsFocus={focusLevel === level}
				onFocusHandled={() => setFocusLevel(null)}
			/>
		)
	}

	const onScreen = wide ? columns : columns.filter((column) => column.level === shownLevel)

	return (
		// biome-ignore lint/a11y/useSemanticElements: a <fieldset> would impose form-field layout on the columns grid; a named role="group" groups the picker's columns
		<div
			data-slot="column-picker"
			{...props}
			ref={ref}
			role="group"
			data-narrow={dataAttr(!wide)}
			data-wide-width={wideWidth}
			onBlur={composeEventHandlers(onBlur, handleBlur, { checkForDefaultPrevented: false })}
			className={cn(k.base, className)}
			style={
				{
					...style,
					'--column-picker-levels': levels.length,
					'--column-picker-column': `${minColumnWidth}px`,
					'--column-picker-row': `${rowHeight}px`,
				} as CSSProperties
			}
		>
			<div ref={columnsRef} data-slot="column-picker-columns" className={cn(k.columns)}>
				{onScreen.map(renderColumn)}
			</div>
			<ColumnPickerNarrowStyle wideWidth={wideWidth} />
		</div>
	)
}

/**
 * The style of the narrow layout: below `wideWidth` px, the columns take one
 * track, and only the first column shows. The open row of a column has no
 * mark and no bold label, because the column that it opens is not on screen.
 * The column marks its open row only while the next column is on screen. Thus
 * the rule gives the server paint the look of the measured narrow layout. The query applies before the picker
 * measures, so the server paint shows the first column of a narrow picker. The
 * narrow layout renders only the column that it shows, so the rule holds after
 * the measure too. The query starts at {@link clientWidthFrom} of `wideWidth`.
 * A rule selects only the pickers of its width, so two pickers with other
 * widths do not share a rule.
 *
 * @internal
 */
function ColumnPickerNarrowStyle({ wideWidth }: { wideWidth: number }) {
	const columns = `[data-wide-width="${wideWidth}"]>[data-slot=column-picker-columns]`

	const rule = `@container column-picker (width < ${clientWidthFrom(wideWidth)}px){${columns}{grid-template-columns:1fr;--column-picker-open-mark:none;--column-picker-open-weight:normal}${columns}>:not(:first-child){display:none}}`

	return <style>{rule}</style>
}
