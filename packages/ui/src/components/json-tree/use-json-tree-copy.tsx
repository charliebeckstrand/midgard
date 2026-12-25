'use client'

import { Copy, Route } from 'lucide-react'
import type { MouseEvent, RefObject } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { copyText } from '../../utilities/export-output'
import type { ContextMenuItem } from '../context-menu/types'
import { TREE_ITEM_SELECTOR } from './json-tree-constants'
import type { JsonTreeCopyTarget } from './json-tree-copy'
import { copyValueText, findCopyTarget } from './json-tree-copy'
import type { JsonValue } from './types'

/** @internal */
const messages = defineMessages({
	menu: {
		id: 'ui.jsonTree.rowActions',
		defaultMessage: 'Row actions',
		description:
			'The name of the menu of a row in a JSON tree. A right-click or a long press on the row opens it.',
	},
	copyValue: {
		id: 'ui.jsonTree.copyValue',
		defaultMessage: 'Copy value',
		description:
			'The item of the menu of a row in a JSON tree that copies the value of the row to the clipboard. An object or an array copies as JSON.',
	},
	copyPath: {
		id: 'ui.jsonTree.copyPath',
		defaultMessage: 'Copy path',
		description:
			'The item of the menu of a row in a JSON tree that copies the path to the value of the row, such as items[0].name.',
	},
})

type JsonTreeCopyOptions = {
	/** The tree element. */
	ref: RefObject<HTMLDivElement | null>
	data: JsonValue
	rootKey: string | undefined
	/** Whether a row opens the menu. */
	contextMenu: boolean
}

/** The menu of the rows, and the handler that aims it. */
type JsonTreeCopy = {
	/** The items of the menu, for the row that opened it. */
	items: ContextMenuItem[]
	/** The accessible name of the menu. */
	name: string
	/** Aims the menu at the row under the event. It goes on the tree element, below the menu. */
	aimMenu: (event: MouseEvent<HTMLDivElement>) => void
}

/** The row of the tree that holds `node`. */
function closestRow(node: EventTarget | null): HTMLElement | null {
	return node instanceof Element ? node.closest<HTMLElement>('[data-path]') : null
}

/**
 * The copy of a {@link JsonTree}: the one menu that serves each row, and the
 * copy shortcut on the focused row. Each row states its node path in
 * `data-path`, so both variants find a value in the same way and no row takes a
 * handler.
 *
 * @internal
 */
export function useJsonTreeCopy({
	ref,
	data,
	rootKey,
	contextMenu,
}: JsonTreeCopyOptions): JsonTreeCopy {
	const intl = useIntl()

	const [target, setTarget] = useState<(JsonTreeCopyTarget & { nodePath: string }) | null>(null)

	const findTarget = (row: HTMLElement | null) => {
		const path = row?.dataset.path

		return path === undefined ? null : findCopyTarget(data, rootKey, path)
	}

	const aimMenu = (event: MouseEvent<HTMLDivElement>) => {
		if (!contextMenu) return

		const row = closestRow(event.target)

		const nodePath = row?.dataset.path

		const found = findTarget(row)

		// The menu is above the tree, so an event that stops here does not open it.
		// The native menu opens between the rows, and a menu of the consumer opens
		// alone.
		if (event.defaultPrevented || nodePath === undefined || !found) {
			event.stopPropagation()

			return
		}

		setTarget({ ...found, nodePath })
	}

	const items = useMemo<ContextMenuItem[]>(() => {
		const copy = (text: string) => {
			copyText(text)

			const tree = ref.current

			if (!tree) return

			const item = [...tree.querySelectorAll<HTMLElement>(TREE_ITEM_SELECTOR)].find(
				(candidate) => closestRow(candidate)?.dataset.path === target?.nodePath,
			)

			// A menu that the pointer opened gives the focus back to no element. The
			// row takes it, so the next key moves on from that row. A closing bracket
			// takes no focus, so the row of its branch does. A window can hold the
			// bracket without that row, and then the tree takes the focus.
			focusFromInput(item ?? tree, { preventScroll: true })
		}

		const copyValue: ContextMenuItem = {
			key: 'copy-value',
			label: intl.formatMessage(messages.copyValue),
			icon: <Glyph icon={Copy} />,
			onAction: () => {
				if (target) copy(copyValueText(target.value))
			},
		}

		if (!target?.path) return [copyValue]

		return [
			copyValue,
			{
				key: 'copy-path',
				label: intl.formatMessage(messages.copyPath),
				icon: <Glyph icon={Route} />,
				onAction: () => copy(target.path),
			},
		]
	}, [ref, target, intl])

	// The native event needs no clipboard permission. The browser sends it to the
	// text selection or to the body, not to the focused row, so the document hears
	// it. A copy of selected text stays with the browser.
	const copyFocused = useStableEvent((event: ClipboardEvent) => {
		const row = closestRow(document.activeElement)

		if (event.defaultPrevented || !event.clipboardData || !ref.current?.contains(row)) return

		if (window.getSelection()?.isCollapsed === false) return

		const found = findTarget(row)

		if (!found) return

		event.preventDefault()

		event.clipboardData.setData('text/plain', copyValueText(found.value))
	})

	useEffect(() => {
		document.addEventListener('copy', copyFocused)

		return () => document.removeEventListener('copy', copyFocused)
	}, [copyFocused])

	return { items, name: intl.formatMessage(messages.menu), aimMenu }
}
