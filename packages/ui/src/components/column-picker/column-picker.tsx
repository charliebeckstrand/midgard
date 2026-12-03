'use client'

import { useComposedRefs } from 'motion/react'
import { useId, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useControllable } from '../../hooks/use-controllable'
import { useResizeObserver } from '../../hooks/use-resize-observer'
import { k } from '../../recipes/kata/column-picker'
import { ColumnPickerColumn } from './column-picker-column'
import { matchesLabel, type ResolvedColumn, resolveColumns } from './column-picker-utilities'
import type { ColumnPickerProps, ColumnPickerShared } from './types'

const EMPTY_PATH: readonly string[] = []

/**
 * Cascading (Miller-column) multi-select over a tree of fixed depth: one
 * column per level, side by side. The first column lists `items`; each next
 * column lists the children of the row opened in the column before it.
 * Pressing a row's label opens it; its checkbox selects it.
 *
 * Every column has a heading and count, its own search, Select all / Deselect
 * all over its filtered rows, an optional per-level slot above its list, and
 * skeleton, empty and no-match states. Columns past `virtualizeAbove` rows are
 * virtualized, so a level can hold thousands of rows.
 *
 * Selection is controlled and domain-agnostic: the picker renders whatever
 * `getState` / `isDisabled` report and calls `onToggle` / `onToggleMany`,
 * leaving inheritance rules to the consumer. {@link createCascadeSelection}
 * supplies the common "a selected parent covers its descendants" model.
 *
 * Keyboard: each column is one Tab stop on its active row's checkbox.
 * ArrowUp/ArrowDown, Home/End and PageUp/PageDown move within the column,
 * Space toggles, Enter or ArrowRight opens the row and moves into the next
 * column, ArrowLeft returns to the previous one.
 *
 * Pointer: a click anywhere on a row except its checkbox goes to the row's
 * label. A click on the open row closes it and the columns after it.
 *
 * When the picker itself is narrower than `minColumnWidth` per level, one
 * column shows at a time: opening a row moves to the next column, and a back
 * button returns. A click on the open row opens it again.
 *
 * @remarks Every row renders at exactly `rowHeight` (the virtualizer assumes
 * uniform rows), so labels and meta truncate rather than wrap.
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
	renderMeta,
	onToggle,
	onToggleMany,
	path: pathProp,
	defaultPath,
	onPathChange,
	matches,
	loading = false,
	rowHeight = 38,
	virtualizeAbove = 50,
	headingLevel = 3,
	minColumnWidth = 176,
	className,
	ref,
	...props
}: ColumnPickerProps<T>) {
	const id = useId()

	const [pathValue, setPath] = useControllable<readonly string[]>({
		value: pathProp,
		defaultValue: defaultPath ?? [],
		onValueChange: onPathChange && ((next) => onPathChange(next ?? EMPTY_PATH)),
	})

	const rootRef = useRef<HTMLDivElement>(null)

	const setRoot = useComposedRefs(rootRef, ref)

	// The picker's own width, not the viewport's, decides the layout: it often
	// sits in a dialog or beside a summary panel. Unmeasured (0: server render,
	// first paint) counts as wide.
	const [width, setWidth] = useState(0)

	useResizeObserver(rootRef, () => setWidth(rootRef.current?.clientWidth ?? 0))

	const wide = width === 0 || width >= levels.length * minColumnWidth

	const [narrowLevel, setNarrowLevel] = useState(0)

	const [focusLevel, setFocusLevel] = useState<number | null>(null)

	const lastLevel = levels.length - 1

	const openable = (node: T, level: number) =>
		level < lastLevel && (hasChildren?.(node, level) ?? true)

	const shared: ColumnPickerShared<T> = {
		getKey,
		getLabel,
		getState,
		isDisabled,
		renderMeta,
		onToggle,
		onToggleMany,
		hasChildren: openable,
		matches: matches ?? ((node, query) => matchesLabel(getLabel(node), query)),
		rowHeight,
		virtualizeAbove,
		headingLevel,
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
		setPath((prev) => [...(prev ?? EMPTY_PATH).slice(0, level), getKey(node)])

		if (!openable(node, level)) return

		if (!wide) setNarrowLevel(level + 1)

		// Narrow: the column holding focus unmounts, so focus follows into the next.
		if (focusNext || !wide) setFocusLevel(level + 1)
	}

	// Wide: a second click on the open row closes it and the columns after it.
	const close = (level: number) => setPath((prev) => (prev ?? EMPTY_PATH).slice(0, level))

	const back = (level: number) => {
		setNarrowLevel(level - 1)

		setFocusLevel(level - 1)
	}

	const focusPrevious = (level: number) => {
		if (wide) setFocusLevel(level - 1)
		else back(level)
	}

	const renderColumn = (column: ResolvedColumn<T>) => {
		const { level } = column

		const config = levels[level]

		if (!config) return null

		const previous = levels[level - 1]

		const nextOnScreen = wide && level < lastLevel

		return (
			<ColumnPickerColumn<T>
				key={`${level}:${column.parent === undefined ? '' : getKey(column.parent)}`}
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
				onClose={wide ? close : undefined}
				onBack={!wide && level > 0 ? () => back(level) : undefined}
				backLabel={previous?.label}
				onFocusPrevious={level > 0 ? () => focusPrevious(level) : undefined}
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
			ref={setRoot}
			role="group"
			data-narrow={dataAttr(!wide)}
			className={cn(k.base, className)}
		>
			<div
				className={cn(k.columns)}
				style={
					wide ? { gridTemplateColumns: `repeat(${levels.length}, minmax(0, 1fr))` } : undefined
				}
			>
				{onScreen.map(renderColumn)}
			</div>
		</div>
	)
}
