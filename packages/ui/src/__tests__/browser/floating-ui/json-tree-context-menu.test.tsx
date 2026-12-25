import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { JsonTreeProps } from '../../../components/json-tree'
import { JsonTree } from '../../../components/json-tree'
import { getSlot, present, renderUI, screen, waitFor } from '../../helpers'
import { makeLongJson } from '../../helpers/json-tree'

/**
 * The menu of a JsonTree row and the copy shortcut (real browser). Only a
 * browser says where a menu key and Ctrl+C send their events, and which element
 * holds the focus after the menu closes. jsdom also windows no rows.
 */

const DATA = makeLongJson({ items: [{ name: 'Ada' }] })

const VARIANTS: [string, Partial<JsonTreeProps>][] = [
	['each row', {}],
	['a window of rows', { maxHeight: '240px' }],
]

/** The row of the name, with the tree open to it. */
const mountTree = vi.defineHelper(async (props: Partial<JsonTreeProps>) => {
	renderUI(<JsonTree data={DATA} defaultExpandDepth={3} search="Ada" {...props} />)

	return present(
		(await screen.findByText('"Ada"')).closest<HTMLElement>('[role="treeitem"]'),
		'the row',
	)
})

/** Selects an item with the pointer, and gives the text that it wrote. */
const pick = vi.defineHelper(async (name: string) => {
	const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()

	await userEvent.click(await screen.findByRole('menuitem', { name }))

	return writeText.mock.calls[0]?.[0]
})

describe.for(VARIANTS)('JsonTree copy with %s', ([, props]) => {
	it('copies from a right-click, and gives the focus to the row', async () => {
		const row = await mountTree(props)

		await userEvent.click(row, { button: 'right' })

		expect(await pick('Copy path')).toBe('items[0].name')

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		expect(document.activeElement).toBe(row)
	})

	it('gives the focus to the branch from its closing bracket', async () => {
		await mountTree(props)

		const tree = screen.getByRole('tree')

		// The bracket of the item that holds the name.
		const bracket = getSlot(tree, 'json-close')

		await userEvent.click(bracket, { button: 'right' })

		expect(await pick('Copy path')).toBe('items[0]')

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: /^0\W*\{/ }))
	})

	it('opens from the focused row with Shift+F10', async () => {
		const row = await mountTree(props)

		row.focus()

		await userEvent.keyboard('{Shift>}{F10}{/Shift}')

		expect(await pick('Copy value')).toBe('Ada')
	})

	it('copies the focused row with the copy keys', async () => {
		const row = await mountTree(props)

		row.focus()

		const copied = new Promise<string | undefined>((resolve) => {
			window.addEventListener(
				'copy',
				(event) => resolve(event.clipboardData?.getData('text/plain')),
				{ once: true },
			)
		})

		await userEvent.keyboard('{ControlOrMeta>}c{/ControlOrMeta}')

		expect(await copied).toBe('Ada')
	})
})

it('gives the focus to the tree when the window holds the bracket without its branch', async () => {
	await mountTree({ maxHeight: '240px' })

	const tree = screen.getByRole('tree')

	tree.scrollTop = tree.scrollHeight

	// The closing bracket of the root is the last row, and the window drops the first.
	const bracket = await waitFor(() => {
		const last = [...tree.querySelectorAll<HTMLElement>('[data-slot="json-close"]')].at(-1)

		expect(last).toHaveAttribute('data-path', '$')

		return present(last, 'the closing bracket')
	})

	await userEvent.click(bracket, { button: 'right' })

	await pick('Copy value')

	await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

	expect(document.activeElement).toBe(tree)
})
