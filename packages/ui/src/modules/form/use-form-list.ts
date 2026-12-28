'use client'

import { useLayoutEffect, useMemo, useRef } from 'react'
import { useControlLock } from '../../primitives/control/context'
import type { FormRowChange } from '../../primitives/form/context'
import {
	useFormActions,
	useFormFieldRegistry,
	useFormSelector,
} from '../../primitives/form/context'
import { formatFormPath } from '../../primitives/form/form-path'
import { focusFirstControl } from './form-focus'

/** One row of {@link useFormList}. */
export type FormListItem<R extends object> = {
	/** The identity of the row. It stays when the row moves. Give it to the `key` of React, or to the `getKey` of a `List`. */
	key: string
	/** The position of the row in the list. */
	index: number
	/** Gives the name that binds a control or a `Message` to a field of the row, such as `stops.1.day`. */
	name: (field: keyof R & string) => string
}

/** The rows of a list field, and the commands that change them. See {@link useFormList}. */
export type FormList<R extends object> = {
	rows: readonly FormListItem<R>[]
	/** Adds a row at the end, and moves the focus to its first control. */
	append: (row: R) => void
	/** Adds a row at `index`, and moves the focus to its first control. */
	insert: (index: number, row: R) => void
	/** Removes the row at `index`. */
	remove: (index: number) => void
	/** Moves the row at `from` to `to`. */
	move: (from: number, to: number) => void
}

const NO_KEYS: readonly string[] = []

/**
 * Gives the rows of a field of the enclosing form that holds a list of objects,
 * and the commands that change them.
 *
 * @param name - The field of the list, such as `stops`. A list in a row of
 * another list has no rows here.
 * @returns The rows and the commands. Outside a `Form`, there are no rows and
 * the commands do nothing.
 * @typeParam R - The shape of a row.
 * @remarks Each row gives the names of its fields. A bindable control or a
 * `Message` thus works in a row as it does at the top of the form. The issues,
 * the flags, and the open checks of a row move with it. The rules of a row are the `row` of
 * the entry of the list in `validate` and in `checks`.
 *
 * The caller renders again when a row comes, goes, or moves, and not when the
 * reader types in a row.
 *
 * To let the reader sort the rows, give `move` to a `List`, as in
 * `onReorder={(_, { from, to }) => move(from, to)}`.
 *
 * A command marks the list touched, so a rule of the list shows its issue. With
 * `validateOn="submit"`, the issue shows only when the list has a result, from a
 * submit or from `setErrors`. While the form or a scope around the caller is
 * locked, such as while a submit runs, the commands do nothing. The focus of a
 * removed row is the work of the list that renders it: set `keepFocusOnRemove`
 * on a `List`.
 */
export function useFormList<R extends object>(name: string): FormList<R> {
	const actions = useFormActions()

	const locked = useControlLock()

	const targets = useFormFieldRegistry()

	const keys = useFormSelector((state) => state.rowKeys[name]) ?? NO_KEYS

	// The keys before an insert, until the new row commits.
	const beforeRef = useRef<readonly string[] | null>(null)

	// The controls of the new row register in their own layout effects, which run
	// before this one.
	useLayoutEffect(() => {
		const before = beforeRef.current

		if (!before || !targets) return

		const index = keys.findLastIndex((key) => !before.includes(key))

		if (index === -1) return

		beforeRef.current = null

		const prefix = formatFormPath({ list: name, index, field: '' })

		const ids = targets.getSnapshot()

		focusFirstControl(
			document,
			Object.keys(ids).filter((field) => field.startsWith(prefix)),
			ids,
		)
	}, [keys, name, targets])

	return useMemo(() => {
		const change = (next: FormRowChange) => {
			if (locked) return

			if (next.type === 'insert' && beforeRef.current === null) beforeRef.current = keys

			actions?.changeRows(name, next)
		}

		return {
			rows: keys.map((key, index) => ({
				key,
				index,
				name: (field) => formatFormPath({ list: name, index, field }),
			})),
			append: (row) => change({ type: 'insert', row }),
			insert: (index, row) => change({ type: 'insert', index, row }),
			remove: (index) => change({ type: 'remove', index }),
			move: (from, to) => change({ type: 'move', from, to }),
		}
	}, [actions, keys, locked, name])
}
