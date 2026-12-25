import { describe, expect, it, vi } from 'vitest'
import { ContextMenu } from '../../components/context-menu'
import type { JsonTreeProps } from '../../components/json-tree'
import { JsonTree } from '../../components/json-tree'
import { fireEvent, getSlot, present, renderUI, screen, stubClipboard } from '../helpers'

const DATA = { name: 'Ada', items: [{ id: 7 }], 'my key': null }

function renderTree(props: Partial<JsonTreeProps> = {}) {
	return renderUI(<JsonTree data={DATA} defaultExpandDepth={Number.POSITIVE_INFINITY} {...props} />)
}

const row = (name: RegExp) => screen.getByRole('treeitem', { name })

/** The names of the items of the open menu. */
const itemNames = () => screen.getAllByRole('menuitem').map((item) => item.textContent)

/** Selects an item of the menu, and gives the text that it wrote to the clipboard. */
function pick(name: string) {
	const writeText = vi.fn(() => Promise.resolve())

	stubClipboard({ writeText })

	fireEvent.click(screen.getByRole('menuitem', { name }))

	return writeText.mock.calls[0]?.[0 as never]
}

/** Copies as the browser does, with the event on the body, and gives the text that the tree set. */
function copy(): string | undefined {
	const setData = vi.fn()

	fireEvent.copy(document.body, { clipboardData: { setData } })

	return setData.mock.calls[0]?.[1]
}

describe('JsonTree context menu', () => {
	it('copies the value of the row with no quotes', () => {
		renderTree()

		fireEvent.contextMenu(screen.getByText('"Ada"'))

		expect(screen.getByRole('menu')).toHaveAccessibleName('Row actions')

		expect(itemNames()).toEqual(['Copy value', 'Copy path'])

		expect(pick('Copy value')).toBe('Ada')
	})

	it('copies the path of the row', () => {
		renderTree({ rootKey: 'user' })

		fireEvent.contextMenu(screen.getByText('"id"'))

		expect(pick('Copy path')).toBe('items[0].id')
	})

	it('copies a branch as formatted JSON, from its closing bracket too', () => {
		const { container } = renderTree()

		fireEvent.contextMenu(
			present(container.querySelectorAll('[data-slot="json-close"]')[1], 'the closing bracket'),
		)

		expect(pick('Copy value')).toBe('[\n  {\n    "id": 7\n  }\n]')
	})

	it('copies the entries that a filter hides', () => {
		renderTree({ search: { value: 'Ada', filter: true } })

		fireEvent.contextMenu(row(/^\{$/))

		expect(pick('Copy value')).toBe(JSON.stringify(DATA, null, 2))
	})

	it('shows no Copy path on the root', () => {
		renderTree()

		fireEvent.contextMenu(row(/^\{$/))

		expect(itemNames()).toEqual(['Copy value'])
	})

	it('copies the root when the root is a scalar', () => {
		renderTree({ data: 'plain' })

		fireEvent.contextMenu(screen.getByText('"plain"'))

		expect(itemNames()).toEqual(['Copy value'])

		expect(pick('Copy value')).toBe('plain')
	})

	it('gives the focus to the row, and to the branch of a closing bracket', () => {
		const { container } = renderTree()

		fireEvent.contextMenu(screen.getByText('"Ada"'))

		pick('Copy value')

		expect(row(/"name"/)).toHaveFocus()

		fireEvent.contextMenu(
			present(container.querySelectorAll('[data-slot="json-close"]')[1], 'the closing bracket'),
		)

		pick('Copy path')

		expect(row(/"items"/)).toHaveFocus()
	})

	it('finds the value of a key that holds a dot', () => {
		renderTree({ data: { 'a.b': 1, 'c.d': { e: 2 } } })

		fireEvent.contextMenu(screen.getByText('"a.b"'))

		expect(pick('Copy path')).toBe('["a.b"]')

		fireEvent.contextMenu(screen.getByText('"e"'))

		expect(pick('Copy path')).toBe('["c.d"].e')
	})

	it('leaves an empty root key out of the path', () => {
		renderTree({ rootKey: '' })

		fireEvent.contextMenu(screen.getByText('"id"'))

		expect(pick('Copy path')).toBe('items[0].id')
	})

	it('copies from a branch that does not collapse', () => {
		renderTree({ collapsible: false })

		fireEvent.contextMenu(screen.getByText('"items"'))

		expect(pick('Copy path')).toBe('items')
	})

	it('aims at each row that opens it in turn', () => {
		renderTree()

		fireEvent.contextMenu(screen.getByText('"Ada"'))

		fireEvent.contextMenu(screen.getByText('null'))

		expect(pick('Copy path')).toBe('["my key"]')
	})

	it('keeps the native menu off the rows', () => {
		renderTree()

		// `fireEvent` gives true when no handler canceled the event.
		expect(fireEvent.contextMenu(screen.getByRole('tree'))).toBe(true)

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	it('opens no menu with contextMenu={false}', () => {
		renderTree({ contextMenu: false })

		expect(fireEvent.contextMenu(screen.getByText('"Ada"'))).toBe(true)

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	it('passes the event to an enclosing menu with contextMenu={false}', () => {
		renderUI(
			<ContextMenu items={[{ label: 'Outer' }]}>
				<JsonTree data={DATA} contextMenu={false} />
			</ContextMenu>,
		)

		fireEvent.contextMenu(screen.getByText('"Ada"'))

		expect(itemNames()).toEqual(['Outer'])
	})

	it('opens no menu when the consumer cancels the event', () => {
		const onContextMenu = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())

		renderTree({ onContextMenu })

		fireEvent.contextMenu(screen.getByText('"Ada"'))

		expect(onContextMenu).toHaveBeenCalledOnce()

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	it('keeps the rows when the menu turns off', () => {
		const { container, rerender } = renderUI(<JsonTree data={DATA} />)

		const tree = getSlot(container, 'json-tree')

		rerender(<JsonTree data={DATA} contextMenu={false} />)

		expect(getSlot(container, 'json-tree')).toBe(tree)
	})
})

describe('JsonTree copy shortcut', () => {
	it.for([true, false])('copies the focused row with contextMenu={%s}', (contextMenu) => {
		renderTree({ contextMenu })

		row(/"name"/).focus()

		expect(copy()).toBe('Ada')

		row(/"items"/).focus()

		expect(copy()).toBe('[\n  {\n    "id": 7\n  }\n]')
	})

	it('copies nothing with no focus on a row', () => {
		renderTree()

		expect(copy()).toBeUndefined()
	})

	it('copies only from the tree that holds the focus', () => {
		renderUI(
			<>
				<JsonTree data="first" />
				<JsonTree data="second" />
			</>,
		)

		row(/second/).focus()

		const setData = vi.fn()

		fireEvent.copy(document.body, { clipboardData: { setData } })

		expect(setData.mock.calls).toEqual([['text/plain', 'second']])
	})

	it('leaves a copy of selected text to the browser', () => {
		renderTree()

		row(/"name"/).focus()

		window.getSelection()?.selectAllChildren(row(/"name"/))

		expect(copy()).toBeUndefined()

		window.getSelection()?.removeAllRanges()
	})

	it('leaves a copy that another handler took', () => {
		renderTree()

		row(/"name"/).focus()

		const cancel = (event: Event) => event.preventDefault()

		document.body.addEventListener('copy', cancel, { once: true })

		expect(copy()).toBeUndefined()
	})

	it('copies nothing after the unmount', () => {
		const { unmount } = renderTree()

		row(/"name"/).focus()

		const remove = vi.spyOn(document, 'removeEventListener')

		unmount()

		expect(remove).toHaveBeenCalledWith('copy', expect.any(Function))
	})
})
