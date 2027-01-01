import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { CodeBlockProps } from '../../components/code'
import { CodeBlock, primeCodeBlock } from '../../components/code'
import { Dialog, DialogBody, DialogPanel } from '../../components/dialog'
import { Drawer, DrawerBody, DrawerPanel } from '../../components/drawer'
import { PdfViewer } from '../../components/pdf-viewer'
import { Sheet, SheetBody, SheetPanel } from '../../components/sheet'
import type { TableProps } from '../../components/table'
import { Table, TableBody, TableCaption, TableCell, TableRow } from '../../components/table'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { frames, getSlot, present, renderUI, screen, waitFor } from '../helpers'

/**
 * {@link useScrollRegion} makes a scroller a tab stop only while its content
 * overflows. The decision is a comparison of the scroll size with the client
 * size, which jsdom reports as zero, so the cases run against real layout.
 *
 * Firefox and Chromium focus an overflowing scroller without help, and Safari
 * does not. The cases check the tab order that the hook sets. The panel
 * case also checks that the body keeps focus when its content fits again.
 */

/** A fixed-width scroller whose content width the case controls. */
function Probe({ label }: { label?: string }) {
	const attach = useScrollRegion({ label })

	const [wide, setWide] = useState(false)

	return (
		<div>
			<button type="button" data-testid="toggle" onClick={() => setWide((prev) => !prev)}>
				toggle
			</button>

			<div ref={attach} data-testid="scroller" style={{ width: 200, overflowX: 'auto' }}>
				<div style={{ width: wide ? 600 : 100, height: 20 }} />
			</div>
		</div>
	)
}

/** The scroller node, once painted. */
function scroller(): HTMLElement {
	return present(screen.getByTestId('scroller'), 'the scroller')
}

describe('useScrollRegion against a real scroller', () => {
	it('adds no tab stop while the content fits', async () => {
		renderUI(<Probe />)

		await frames()

		expect(scroller()).not.toHaveAttribute('tabindex')
	})

	it('adds the tab stop while the content overflows, and removes it on a fit', async () => {
		renderUI(<Probe />)

		await frames()

		screen.getByTestId('toggle').click()

		await waitFor(() => expect(scroller().getAttribute('tabindex')).toBe('0'))

		// No name, so no landmark.
		expect(scroller()).not.toHaveAttribute('role')

		screen.getByTestId('toggle').click()

		await waitFor(() => expect(scroller()).not.toHaveAttribute('tabindex'))
	})

	it('keeps the focus when the content fits again, until the focus leaves', async () => {
		renderUI(<Probe />)

		const toggle = screen.getByTestId('toggle')

		toggle.click()

		await waitFor(() => expect(scroller().tabIndex).toBe(0))

		scroller().focus()

		toggle.click()

		await waitFor(() => expect(scroller().getAttribute('tabindex')).toBe('-1'))

		// The browser takes the focus from a node with no `tabindex` in a later frame.
		await frames()

		expect(scroller()).toHaveFocus()

		toggle.focus()

		expect(scroller()).not.toHaveAttribute('tabindex')
	})

	it('names the region only while it overflows', async () => {
		renderUI(<Probe label="Orders" />)

		await frames()

		expect(scroller()).not.toHaveAttribute('role')

		expect(scroller()).not.toHaveAttribute('aria-label')

		screen.getByTestId('toggle').click()

		await waitFor(() => expect(scroller().getAttribute('role')).toBe('region'))

		expect(scroller().getAttribute('aria-label')).toBe('Orders')

		screen.getByTestId('toggle').click()

		await waitFor(() => expect(scroller()).not.toHaveAttribute('role'))

		expect(scroller()).not.toHaveAttribute('aria-label')
	})
})

describe('useScrollRegion on a box that does not scroll', () => {
	function Visible() {
		const attach = useScrollRegion()

		return (
			<div ref={attach} data-testid="scroller" style={{ width: 200, overflow: 'visible' }}>
				<div style={{ width: 600, height: 20 }} />
			</div>
		)
	}

	it('adds no tab stop when the overflow is visible', async () => {
		renderUI(<Visible />)

		await frames()

		// The content passes the edge, but the box does not scroll.
		expect(scroller().scrollWidth).toBeGreaterThan(scroller().clientWidth)

		expect(scroller()).not.toHaveAttribute('tabindex')
	})
})

describe('Table scroll container', () => {
	/**
	 * A table with one 600px cell in a box of `width`. A `caption` adds a TableCaption with that
	 * text and id.
	 */
	function Wide({
		width = 300,
		caption,
		tableProps,
	}: {
		width?: number
		caption?: { text: string; id?: string }
		tableProps?: TableProps['tableProps']
	}) {
		return (
			<div style={{ width }}>
				<Table tableProps={tableProps}>
					{caption && <TableCaption id={caption.id}>{caption.text}</TableCaption>}
					<TableBody>
						<TableRow>
							<TableCell>
								<div style={{ width: 600 }}>wide cell</div>
							</TableCell>
						</TableRow>
					</TableBody>
				</Table>
			</div>
		)
	}

	function container(): HTMLElement {
		return getSlot(document, 'table')
	}

	it('is a named tab stop while the table overflows', async () => {
		renderUI(<Wide tableProps={{ 'aria-label': 'Activity' }} />)

		await waitFor(() => expect(container().getAttribute('tabindex')).toBe('0'))

		expect(container().getAttribute('role')).toBe('region')

		expect(container().getAttribute('aria-label')).toBe('Activity')
	})

	it('adds no tab stop while the table fits', async () => {
		renderUI(<Wide width={900} tableProps={{ 'aria-label': 'Activity' }} />)

		await frames()

		expect(container()).not.toHaveAttribute('tabindex')

		expect(container()).not.toHaveAttribute('role')
	})

	it.each([
		['the id', 'activity-caption', 'aria-labelledby', 'activity-caption'],
		['the text', undefined, 'aria-label', 'Activity'],
	])(
		'takes the name of a TableCaption through %s while the table overflows',
		async (_, id, attribute, value) => {
			renderUI(<Wide caption={{ text: 'Activity', id }} />)

			await waitFor(() => expect(container().getAttribute('role')).toBe('region'))

			expect(container().getAttribute(attribute)).toBe(value)
		},
	)

	it('takes the aria-label of tableProps before the id of a TableCaption', async () => {
		renderUI(
			<Wide
				caption={{ text: 'Q3 report', id: 'orders-caption' }}
				tableProps={{ 'aria-label': 'Orders' }}
			/>,
		)

		await waitFor(() => expect(container().getAttribute('role')).toBe('region'))

		expect(container().getAttribute('aria-label')).toBe('Orders')

		expect(container()).not.toHaveAttribute('aria-labelledby')
	})
})

describe('CodeBlock scroll container', () => {
	/**
	 * The scroll container of the block, once painted. It is the child of the
	 * frame that reads left to right. The canvas layer of a highlight comes
	 * before it.
	 */
	function content(): HTMLElement {
		const block = getSlot(document, 'code-block')

		return present(
			block.querySelector<HTMLElement>(':scope > [dir="ltr"]'),
			'the code scroll container',
		)
	}

	it.each<[string, CodeBlockProps['lang'], string | undefined, string]>([
		['the default name', undefined, undefined, 'Code'],
		['the name of its language', 'typescript', undefined, 'TypeScript code'],
		['the name of a language alias', 'bash', undefined, 'Shell code'],
		// Markdown gives `text`, a Shiki special language, to a fence with no language.
		['the default name for plain text', 'text' as CodeBlockProps['lang'], undefined, 'Code'],
		['its label', 'typescript', 'Install command', 'Install command'],
	])('is a region with %s while a line overflows', async (_name, lang, label, name) => {
		renderUI(
			<div style={{ width: 200 }}>
				<CodeBlock code={'const value = 1; '.repeat(40)} lang={lang} copy={false} label={label} />
			</div>,
		)

		await waitFor(() => expect(content().getAttribute('tabindex')).toBe('0'))

		expect(content().getAttribute('role')).toBe('region')

		expect(content().getAttribute('aria-label')).toBe(name)
	})

	it('gives blocks of two languages two region names', async () => {
		const line = 'const value = 1; '.repeat(40)

		renderUI(
			<div style={{ width: 200 }}>
				<CodeBlock code={line} lang="typescript" copy={false} />
				<CodeBlock code={line} lang="bash" copy={false} />
			</div>,
		)

		await waitFor(() => expect(screen.getAllByRole('region')).toHaveLength(2))

		expect(
			screen.getAllByRole('region').map((region) => region.getAttribute('aria-label')),
		).toEqual(['TypeScript code', 'Shell code'])
	})

	it('measures again when the code switches between two cached snippets', async () => {
		const wide = 'const swapWide = 1; '.repeat(40)

		const narrow = 'const swapNarrow = 1'

		// Two snippets of one line each, in the shape that the worker gives. The
		// switch keeps the size of each box, so no resize reports the new width.
		for (const code of [wide, narrow]) {
			primeCodeBlock({
				code,
				html: `<pre class="shiki" tabindex="-1"><code><span class="line"><span>${code}</span></span></code></pre>`,
				bg: '#0d1117',
				type: 'dark',
			})
		}

		const block = (code: string) => (
			<div style={{ width: 200 }}>
				<CodeBlock code={code} copy={false} />
			</div>
		)

		const { rerender } = renderUI(block(wide))

		await waitFor(() => expect(content().getAttribute('tabindex')).toBe('0'))

		rerender(block(narrow))

		// The block paints the cached markup, not the plain fallback.
		expect(content().querySelector('pre.shiki')?.textContent).toBe(narrow)

		await waitFor(() => expect(content()).not.toHaveAttribute('tabindex'))

		expect(content()).not.toHaveAttribute('role')

		rerender(block(wide))

		await waitFor(() => expect(content().getAttribute('tabindex')).toBe('0'))

		expect(content().getAttribute('role')).toBe('region')
	})
})

describe('PdfViewer viewport', () => {
	// A plain 600 by 800 page, so no PDF has to load.
	const page = `data:image/svg+xml,${encodeURIComponent(
		'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="white"/></svg>',
	)}`

	it('is a region named "Page" while a zoomed page overflows it', async () => {
		renderUI(
			<div style={{ width: 400, height: 600 }}>
				<PdfViewer pages={[{ src: page }]} defaultZoom={3} aria-label="Report" />
			</div>,
		)

		const viewport = await waitFor(() => {
			const node = getSlot(document, 'pdf-viewer-viewport')

			expect(node.getAttribute('tabindex')).toBe('0')

			return node
		})

		expect(viewport.getAttribute('role')).toBe('region')

		expect(viewport.getAttribute('aria-label')).toBe('Page')
	})
})

describe('panel body', () => {
	/** The body of the open dialog. */
	function body(): HTMLElement {
		return getSlot(document, 'dialog-body')
	}

	it('keeps focus but leaves the tab order when the content fits again', async () => {
		const dialog = (height: number) => (
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel aria-label="Terms">
					<DialogBody style={{ maxHeight: 100 }}>
						<div style={{ height }} />
					</DialogBody>
				</DialogPanel>
			</Dialog>
		)

		const { rerender } = renderUI(dialog(500))

		await waitFor(() => expect(body().tabIndex).toBe(0))

		body().focus()

		expect(body()).toHaveFocus()

		rerender(dialog(20))

		await waitFor(() => expect(body().tabIndex).toBe(-1))

		await frames()

		expect(body()).toHaveFocus()
	})

	it('adds no tab stop while its content fits', async () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel aria-label="Terms">
					<DialogBody>
						<div style={{ height: 20 }} />
					</DialogBody>
				</DialogPanel>
			</Dialog>,
		)

		await frames()

		expect(body()).not.toHaveAttribute('tabindex')
	})

	// A `tabindex` of -1 would let the press move the focus to the body, and the
	// next key would then show a focus ring around text that does not scroll.
	it('takes no focus from a press on its text while its content fits', async () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel aria-label="Terms">
					<DialogBody>Short text</DialogBody>
				</DialogPanel>
			</Dialog>,
		)

		await frames()

		await userEvent.click(screen.getByText('Short text'))

		await userEvent.keyboard('{ArrowDown}')

		expect(body()).not.toHaveFocus()
	})
})

// A drawer body and a sheet body are as wide as their panel, and the panel
// clips. The focus ring of the body goes in the room that the body keeps for the
// rings of its content, so it shows on each side.
describe('drawer and sheet body focus ring', () => {
	it.for([
		[
			'DrawerBody',
			'drawer',
			<Drawer key="drawer" open onOpenChange={() => {}}>
				<DrawerPanel aria-label="Terms">
					<DrawerBody style={{ maxHeight: 100 }}>
						<div style={{ height: 500 }} />
					</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		],
		[
			'SheetBody',
			'sheet',
			<Sheet key="sheet" open onOpenChange={() => {}}>
				<SheetPanel aria-label="Terms">
					<SheetBody style={{ maxHeight: 100 }}>
						<div style={{ height: 500 }} />
					</SheetBody>
				</SheetPanel>
			</Sheet>,
		],
	] as const)('%s keeps its ring inside the panel', async ([, slot, ui]) => {
		renderUI(ui)

		const body = present(
			document.querySelector<HTMLElement>(`[data-slot="${slot}-body"]`),
			'the body',
		)

		await waitFor(() => expect(body.getAttribute('tabindex')).toBe('0'))

		const panel = present(document.querySelector<HTMLElement>(`[data-slot="${slot}"]`), 'the panel')

		const style = getComputedStyle(body)

		const reach = Number.parseFloat(style.outlineWidth) + Number.parseFloat(style.outlineOffset)

		const box = body.getBoundingClientRect()

		const frame = panel.getBoundingClientRect()

		expect(reach).toBeGreaterThan(0)

		expect(box.left - reach).toBeGreaterThanOrEqual(frame.left)

		expect(box.right + reach).toBeLessThanOrEqual(frame.right)
	})
})

describe('Grid scroll container', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	const rows: Row[] = Array.from({ length: 200 }, (_, index) => ({
		id: index + 1,
		name: `Name ${index + 1}`,
	}))

	/** A windowed grid of 200 rows, and its scroller once the first row shows. */
	async function renderWindow({ navigable }: { navigable: boolean }) {
		const view = renderUI(
			<Grid
				navigable={navigable}
				maxHeight="180px"
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
			/>,
		)

		await waitFor(() => expect(screen.queryByText('Name 1')).not.toBeNull())

		return getSlot(view.container, 'grid-scroll')
	}

	it('is a tab stop with no cursor, so a keyboard user can scroll the window', async () => {
		const scroll = await renderWindow({ navigable: false })

		await waitFor(() => expect(scroll.getAttribute('tabindex')).toBe('0'))

		// The table inside has the name of the grid, so the scroller is no landmark.
		expect(scroll).not.toHaveAttribute('role')
	})

	it('adds no tab stop under the cursor, which is the one tab stop of the grid', async () => {
		const scroll = await renderWindow({ navigable: true })

		await frames()

		expect(scroll).not.toHaveAttribute('tabindex')
	})
})
