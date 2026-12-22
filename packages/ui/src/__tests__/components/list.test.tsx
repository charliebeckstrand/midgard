import type { ElementType } from 'react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Confirm } from '../../components/confirm'
import { DrawerBody } from '../../components/drawer'
import type { ListItemProps, ListProps, ListReorderDetail } from '../../components/list'
import { List, ListDescription, ListHandle, ListItem, ListLabel } from '../../components/list'
import { ControlScope } from '../../primitives/control/context'
import { intlEn } from '../../primitives/intl/intl-catalog'
import { Portal } from '../../primitives/portal/portal'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import { WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import { DensityProvider } from '../../providers/density'
import { sen } from '../../recipes/kiso'
import {
	allBySlot,
	ariaTarget,
	bySlot,
	expectAnnouncement,
	fireEvent,
	getSlot,
	present,
	renderUI,
	screen,
	setupUser,
} from '../helpers'
import { hydrateServerRender, serverMarkup } from '../helpers/hydrate'
import { stubResizeObserver } from '../helpers/stub-resize-observer'

type Item = { id: string; label: string }

const items: Item[] = [
	{ id: 'a', label: 'Alpha' },
	{ id: 'b', label: 'Bravo' },
	{ id: 'c', label: 'Charlie' },
]

describe('List', () => {
	it('renders a data-slot="list" ul with one list item per input', () => {
		const { container } = renderUI(
			<List items={items} getKey={(i) => i.id}>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>,
		)

		const el = bySlot(container, 'list')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('UL')

		expect(allBySlot(container, 'list-item')).toHaveLength(items.length)
	})

	it('shows a handle on each row only when the list reorders', () => {
		const readOnly = renderUI(
			<List items={items} getKey={(i) => i.id}>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>,
		)

		expect(allBySlot(readOnly.container, 'list-handle')).toHaveLength(0)

		const reorderable = renderUI(
			<List items={items} getKey={(i) => i.id} onReorder={() => {}}>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>,
		)

		expect(allBySlot(reorderable.container, 'list-handle')).toHaveLength(items.length)
	})

	it('inserts no handle under `handle={false}`, and keeps the one that an item places', () => {
		const { container } = renderUI(
			<List items={items} getKey={(i) => i.id} handle={false} onReorder={() => {}}>
				{(item) => (
					<ListItem>
						<ListHandle />
						{item.label}
					</ListItem>
				)}
			</List>,
		)

		const handles = allBySlot(container, 'list-handle')

		expect(handles).toHaveLength(items.length)

		for (const handle of handles)
			expect(handle.closest('[data-slot="list-item-content"]')).not.toBeNull()
	})

	it('shows a disabled handle in a disabled list, and none in a disabled read-only list', () => {
		const disabled = renderUI(
			<List items={items} getKey={(i) => i.id} onReorder={() => {}} disabled>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>,
		)

		const handles = allBySlot(disabled.container, 'list-handle')

		expect(handles).toHaveLength(items.length)

		for (const handle of handles) expect(handle).toHaveAttribute('data-disabled')

		expect(getSlot(disabled.container, 'list')).toHaveAttribute('data-disabled')

		for (const row of allBySlot(disabled.container, 'list-item')) {
			expect(row).toHaveAttribute('data-disabled')
		}

		const readOnly = renderUI(
			<List items={items} getKey={(i) => i.id} disabled>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>,
		)

		expect(allBySlot(readOnly.container, 'list-handle')).toHaveLength(0)

		expect(getSlot(readOnly.container, 'list')).not.toHaveAttribute('data-disabled')

		for (const row of allBySlot(readOnly.container, 'list-item')) {
			expect(row).not.toHaveAttribute('data-disabled')
		}
	})

	it('reflects orientation on data attribute', () => {
		const { container } = renderUI(
			<List items={items} getKey={(i) => i.id} orientation="horizontal">
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>,
		)

		const el = bySlot(container, 'list')

		expect(el).toHaveAttribute('data-orientation', 'horizontal')
	})
})

describe('List: window', () => {
	/** More rows than a list renders whole. */
	const many = Array.from({ length: WINDOW_ABOVE + 50 }, (_, at) => ({
		id: String(at),
		label: `Row ${at}`,
	}))

	const Rows = () => (
		<List items={many} getKey={(i) => i.id}>
			{(item) => <ListItem>{item.label}</ListItem>}
		</List>
	)

	it('renders the rows that fill a tall screen on the server', () => {
		const markup = serverMarkup(
			<DrawerBody>
				<Rows />
			</DrawerBody>,
		)

		const rows = allBySlot(markup, 'list-item').length

		// The window assumes a tall scroller until the scroller measures, so the server
		// paints the rows that fill it, not only the first twelve.
		expect(rows).toBeGreaterThan(12)

		expect(rows).toBeLessThan(many.length)
	})

	it('renders each row of a list at the threshold', () => {
		const markup = serverMarkup(
			<DrawerBody>
				<List items={many.slice(0, WINDOW_ABOVE)} getKey={(i) => i.id}>
					{(item) => <ListItem>{item.label}</ListItem>}
				</List>
			</DrawerBody>,
		)

		expect(allBySlot(markup, 'list-item')).toHaveLength(WINDOW_ABOVE)
	})

	it('renders each row of a long list outside a scroll region', () => {
		const markup = serverMarkup(<Rows />)

		expect(allBySlot(markup, 'list-item')).toHaveLength(many.length)
	})

	it('windows a long list in the body of a confirm', () => {
		renderUI(
			<Confirm open onOpenChange={() => {}} onConfirm={() => {}} title="Pick">
				<Rows />
			</Confirm>,
		)

		const rows = allBySlot(document.body, 'list-item').length

		expect(rows).toBeGreaterThan(0)

		expect(rows).toBeLessThan(many.length)
	})

	it('renders each row of a long list in a portal in a scroll region', () => {
		// The surface of the portal does not scroll with the region that opened it.
		renderUI(
			<DrawerBody>
				<Portal open>
					<Rows />
				</Portal>
			</DrawerBody>,
		)

		expect(allBySlot(document.body, 'list-item')).toHaveLength(many.length)
	})

	it('renders each row of a long reorderable list in a scroll region', () => {
		// A drag needs every row that it can pass over.
		const markup = serverMarkup(
			<DrawerBody>
				<List items={many} getKey={(i) => i.id} onReorder={() => {}}>
					{(item) => <ListItem>{item.label}</ListItem>}
				</List>
			</DrawerBody>,
		)

		expect(allBySlot(markup, 'list-item')).toHaveLength(many.length)
	})

	it('renders each row of a long disabled reorderable list in a scroll region', () => {
		// The list can turn enabled, so it does not window while it is disabled.
		const markup = serverMarkup(
			<DrawerBody>
				<List items={many} getKey={(i) => i.id} onReorder={() => {}} disabled>
					{(item) => <ListItem>{item.label}</ListItem>}
				</List>
			</DrawerBody>,
		)

		expect(allBySlot(markup, 'list-item')).toHaveLength(many.length)
	})

	it('renders an undefined item of the window at its place in the set', () => {
		const sparse = [undefined, ...many.slice(1).map((item) => item.label)]

		const markup = serverMarkup(
			<DrawerBody>
				<List items={sparse}>{(label) => <ListItem>{label ?? 'None'}</ListItem>}</List>
			</DrawerBody>,
		)

		const first = allBySlot(markup, 'list-item')[0]

		expect(first).toHaveTextContent('None')

		expect(first).toHaveAttribute('aria-posinset', '1')

		expect(first).toHaveAttribute('aria-setsize', String(sparse.length))
	})

	it('pads the rows below the server window at the row pitch of CSS', () => {
		const markup = serverMarkup(
			<DrawerBody>
				<Rows />
			</DrawerBody>,
		)

		const rest = many.length - allBySlot(markup, 'list-item').length

		// The server cannot measure a row, so the padding is a CSS length that the
		// rows give after hydration too.
		expect(getSlot(markup, 'list').getAttribute('style')).toBe(
			`padding-top:0;padding-bottom:calc(${rest} * calc(var(--list-row) + var(--list-row-gap, 0px)))`,
		)
	})

	it('hydrates the rows of the server window with no mismatch', () => {
		const { onRecoverableError, consoleError } = hydrateServerRender(
			<DrawerBody>
				<Rows />
			</DrawerBody>,
		)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()
	})

	it('renders no window of a tall screen in a mount after the hydration', () => {
		const drawn = new Set<string>()

		renderUI(
			<DrawerBody>
				<List items={many} getKey={(i) => i.id}>
					{(item) => {
						drawn.add(item.id)

						return <ListItem>{item.label}</ListItem>
					}}
				</List>
			</DrawerBody>,
		)

		// No server markup waits for the rows, so the first commit draws only the rows
		// that stand in for an empty window, and the scroller measures before the paint.
		expect(drawn.size).toBe(12)
	})

	it('observes the list and each ancestor up to the child of the scroller', () => {
		const observers = stubResizeObserver()

		const { container } = renderUI(
			<DrawerBody>
				<section>
					<div>
						<Rows />
					</div>
				</section>
			</DrawerBody>,
		)

		const list = getSlot(container, 'list')

		const parent = present(list.parentElement, 'the parent of the list')

		// The virtualizer observes the scroller with an observer of its own, so the
		// case reads the observer of the window: the one that starts at the list.
		const windowObserver = observers.find((observer) => observer.targets[0] === list)

		expect(windowObserver?.targets).toEqual([list, parent, parent.parentElement])
	})

	it('observes no row', () => {
		const observers = stubResizeObserver()

		const { container } = renderUI(
			<main>
				<DrawerBody>
					<Rows />
				</DrawerBody>
			</main>,
		)

		const list = getSlot(container, 'list')

		const scroller = present(list.parentElement, 'the scroller')

		// CSS gives each row one height, so the window measures no row.
		const observed = observers.flatMap((observer) => observer.targets)

		expect(new Set(observed)).toEqual(new Set([list, scroller]))
	})
})

describe('ListItem', () => {
	/** One row of a read-only list. A case changes only the props that it tests. */
	function renderRow(
		itemProps: Omit<ListItemProps<ElementType>, 'children'> = {},
		listProps: Pick<ListProps<Item>, 'variant'> = {},
	) {
		return renderUI(
			<List items={items.slice(0, 1)} getKey={(i) => i.id} {...listProps}>
				{(item) => <ListItem {...itemProps}>{item.label}</ListItem>}
			</List>,
		)
	}

	it('renders a data-slot="list-item" li exposing the stable item id via data-item-id', () => {
		const { container } = renderRow()

		const el = bySlot(container, 'list-item')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('LI')

		expect(bySlot(container, 'list-item')).toHaveAttribute('data-item-id', 'a')
	})

	it('renders the content as a div by default', () => {
		const { container } = renderRow()

		const content = bySlot(container, 'list-item-content')

		expect(content?.tagName).toBe('DIV')
	})

	it('renders the content as the requested element via as', () => {
		const { container } = renderRow({ as: 'button' })

		const content = bySlot(container, 'list-item-content')

		expect(content?.tagName).toBe('BUTTON')

		// Polymorphic stamps type="button" on a rendered <button>.
		expect(content).toHaveAttribute('type', 'button')
	})

	it('renders the content as a link when href is provided, keeping the li wrapper', () => {
		const { container } = renderRow({ href: '/path' })

		// The wrapper stays an <li>; only the inner content switches to the link.
		expect(bySlot(container, 'list-item')?.tagName).toBe('LI')

		const content = bySlot(container, 'list-item-content')

		expect(content?.tagName).toBe('A')

		expect(content).toHaveAttribute('href', '/path')
	})

	it('mutes linked content at rest and steps to the strong neutral on hover', () => {
		const { container } = renderRow({ href: '/path' })

		const className = bySlot(container, 'list-item-content')?.className ?? ''

		// `iro.on.wash.muted`, not the page-surface `muted`: see `iro/ramp.ts`.
		// `__tests__/recipes/contrast.test.ts` owns the ratio; this owns the step.
		expect(className).toMatch(/(^|\s)text-zinc-600(\s|$)/)

		expect(className).toMatch(/(^|\s)dark:text-zinc-400(\s|$)/)

		expect(className).toContain(
			'group-hover/list-item:not-disabled:not-data-disabled:text-zinc-950',
		)

		expect(className).toContain(
			'dark:group-hover/list-item:not-disabled:not-data-disabled:text-white',
		)
	})

	it('gives clickable content the same treatment as a link, plus the pointer', () => {
		const { container } = renderRow({ as: 'button', onClick: vi.fn() })

		const className = bySlot(container, 'list-item-content')?.className ?? ''

		expect(className).toMatch(/(^|\s)text-zinc-600(\s|$)/)

		expect(className).toContain(
			'group-hover/list-item:not-disabled:not-data-disabled:text-zinc-950',
		)

		expect(className).toContain(
			'dark:group-hover/list-item:not-disabled:not-data-disabled:text-white',
		)

		expect(className).toContain('cursor-pointer')
	})

	it('renders a button content area for a row with onClick and no as', () => {
		const onClick = vi.fn()

		const { container } = renderUI(
			<List items={items.slice(0, 2)} getKey={(i) => i.id}>
				{(item) =>
					item === items[0] ? (
						<ListItem onClick={onClick}>{item.label}</ListItem>
					) : (
						<ListItem>{item.label}</ListItem>
					)
				}
			</List>,
		)

		const [clickable, inert] = Array.from(
			container.querySelectorAll<HTMLElement>('[data-slot="list-item-content"]'),
		)

		// A `<div>` with a click handler takes no focus and no Enter or Space.
		expect(clickable?.tagName).toBe('BUTTON')

		expect(clickable).toHaveAttribute('type', 'button')

		expect(inert?.tagName).toBe('DIV')

		fireEvent.click(present(clickable, 'clickable content'))

		expect(onClick).toHaveBeenCalledOnce()
	})

	it('reads a conditional handler by its value, not by the key it leaves behind', () => {
		// `onClick={enabled ? open : undefined}` keeps the key on an inert row, so a
		// key-presence test would promise a pointer the row never honors.
		const { container } = renderRow({ as: 'button', onClick: undefined })

		const className = bySlot(container, 'list-item-content')?.className ?? ''

		expect(className).not.toMatch(/(^|\s)text-zinc-600(\s|$)/)

		expect(className).not.toContain('cursor-pointer')
	})

	it('keeps inert content on the inherited item color', () => {
		const { container } = renderRow()

		const className = bySlot(container, 'list-item-content')?.className ?? ''

		expect(className).not.toMatch(/(^|\s)text-zinc-600(\s|$)/)

		expect(className).not.toContain(
			'group-hover/list-item:not-disabled:not-data-disabled:text-zinc-950',
		)
	})

	it('forwards HTML attributes to the content element', () => {
		const { container } = renderRow({ id: 'content-id' })

		expect(bySlot(container, 'list-item-content')).toHaveAttribute('id', 'content-id')
	})

	/** One interactive row of a variant, so each wash can be read off its `<li>`. */
	function renderWash(variant: 'separated' | 'outline' | 'plain' | 'solid'): string {
		const { container } = renderRow({ as: 'button', onClick: vi.fn() }, { variant })

		return bySlot(container, 'list-item')?.className ?? ''
	}

	it('washes a row on bare ground with the standard tint, doubled inside a glass parent', () => {
		for (const variant of ['plain', 'outline'] as const) {
			const className = renderWash(variant)

			expect(className).toContain('not-disabled:not-data-disabled:hover:bg-zinc-950/5')

			expect(className).toContain(
				'dark:group-data-glass/glass:not-disabled:not-data-disabled:hover:bg-white/10',
			)
		}
	})

	it('moves both washes of a rounded divided row onto its `::before` layer', () => {
		for (const variant of ['plain', 'outline'] as const) {
			const { container } = renderRow(
				{ rounded: true, as: 'button', onClick: vi.fn() },
				{ variant },
			)

			const className = bySlot(container, 'list-item')?.className ?? ''

			expect(className).toContain('not-disabled:not-data-disabled:hover:before:bg-zinc-950/5')

			expect(className).toContain(
				'dark:group-data-glass/glass:not-disabled:not-data-disabled:hover:before:bg-white/10',
			)

			expect(className).not.toContain('hover:bg-')
		}
	})

	it('steps a card to the neighboring shade rather than washing its surface away', () => {
		const className = renderWash('separated')

		// An alpha wash replaces `omote.bg.surface` instead of darkening it, so the
		// card would go see-through to whatever it covers while the pointer rests on
		// it. The hover has to stay opaque.
		expect(className).toContain('not-disabled:not-data-disabled:hover:bg-zinc-100')

		expect(className).toContain('dark:not-disabled:not-data-disabled:hover:bg-zinc-800')

		expect(className).not.toContain('hover:bg-white/5')

		expect(className).not.toContain('hover:bg-zinc-950/5')
	})

	it('steps the solid row’s wash past the fill it already rests on', () => {
		const className = renderWash('solid')

		// Double the `omote.bg.tint` the row rests on, in each mode.
		expect(className).toContain('not-disabled:not-data-disabled:hover:bg-zinc-950/10')

		expect(className).toContain('dark:not-disabled:not-data-disabled:hover:bg-white/20')

		expect(className).not.toContain('hover:bg-white/5')
	})

	it('keeps the glass allowance off the variants that carry their own fill', () => {
		// `tint.glass` outranks a plain wash by selector, so a filled row that emitted
		// both would take the ambient 10%, which on a solid dark row is the fill
		// repainted, and on a card is the surface gone.
		for (const variant of ['separated', 'solid'] as const) {
			expect(renderWash(variant)).not.toContain('group-data-glass/glass')
		}
	})

	it('leaves an inert row unwashed', () => {
		const { container } = renderRow()

		const item = bySlot(container, 'list-item')

		expect(item?.className ?? '').not.toContain('hover:bg-')

		expect(item).not.toHaveAttribute('data-interactive')
	})

	it('takes `interactive` over what the handlers say, in both directions', () => {
		// A row whose only handler sits on a child reads as inert to the derivation,
		// and a row that carries one for another reason reads as a target it is not.
		const { container } = renderUI(
			<List items={items.slice(0, 2)} variant="plain" getKey={(i) => i.id}>
				{(item, index) =>
					index === 0 ? (
						<ListItem interactive>{item.label}</ListItem>
					) : (
						<ListItem interactive={false} as="button" onClick={vi.fn()}>
							{item.label}
						</ListItem>
					)
				}
			</List>,
		)

		const [forced, suppressed] = [...container.querySelectorAll('[data-slot="list-item"]')]

		expect(forced).toHaveAttribute('data-interactive')

		expect(forced?.className ?? '').toContain('hover:bg-zinc-950/5')

		expect(suppressed).not.toHaveAttribute('data-interactive')

		expect(suppressed?.className ?? '').not.toContain('hover:bg-zinc-950/5')
	})

	it('stretches the row’s own handler over the whole painted row', () => {
		const { container } = renderRow({
			as: 'button',
			onClick: vi.fn(),
			suffix: <button type="button">More</button>,
		})

		// The content column is only `flex-1`, so the padding, the gaps, and the
		// suffix chrome sat outside the target until the `::after` covered them.
		const content = bySlot(container, 'list-item-content')?.className ?? ''

		expect(content).toContain('after:absolute')

		expect(content).toContain('after:inset-0')

		const row = bySlot(container, 'list-item')?.className ?? ''

		// The row is the overlay's containing block, and the slots beside the content
		// column step over it: a trailing control has to stay pressable.
		expect(row).toContain('relative')

		expect(row).toContain('[&>*:not([data-slot=list-item-content])]:z-10')
	})

	it('stretches a linked row the same way', () => {
		const { container } = renderRow({ href: '/path' })

		expect(bySlot(container, 'list-item-content')?.className ?? '').toContain('after:absolute')
	})

	it('leaves an inert row’s padding inert', () => {
		const { container } = renderRow()

		expect(bySlot(container, 'list-item-content')?.className ?? '').not.toContain('after:absolute')

		expect(bySlot(container, 'list-item')?.className ?? '').not.toContain(
			'[&>*:not([data-slot=list-item-content])]:z-10',
		)
	})

	it('never stretches over the handler it cannot reach', () => {
		// `interactive` paints a row whose only handler sits on a child. The overlay
		// delivers a press to the content area alone, so stretching it there would
		// cover that child rather than serve it.
		const { container } = renderUI(
			<List items={items.slice(0, 2)} variant="plain" getKey={(i) => i.id}>
				{(item, index) =>
					index === 0 ? (
						<ListItem interactive>
							<button type="button">{item.label}</button>
						</ListItem>
					) : (
						<ListItem interactive={false} as="button" onClick={vi.fn()}>
							{item.label}
						</ListItem>
					)
				}
			</List>,
		)

		const contents = allBySlot(container, 'list-item-content')

		expect(contents).toHaveLength(2)

		// A row that suppresses the treatment gets no target it does not paint either.
		for (const content of contents) {
			expect(content.className).not.toContain('after:absolute')
		}
	})

	it('adds corners on `rounded` and never takes a variant’s own away', () => {
		const { container } = renderUI(
			<List items={items.slice(0, 2)} variant="plain" getKey={(i) => i.id}>
				{(item, index) => <ListItem rounded={index === 0}>{item.label}</ListItem>}
			</List>,
		)

		const [on, off] = [...container.querySelectorAll('[data-slot="list-item"]')]

		expect(on?.className ?? '').toContain('rounded-lg')

		expect(off?.className ?? '').not.toContain('rounded-lg')

		const { container: separated } = renderUI(
			<List items={items.slice(0, 1)} variant="separated" getKey={(i) => i.id}>
				{(item) => <ListItem rounded={false}>{item.label}</ListItem>}
			</List>,
		)

		expect(bySlot(separated, 'list-item')?.className ?? '').toContain('rounded-lg')
	})

	it('gives a `bare` row no padding and no divider, and spaces the rows apart', () => {
		const { container } = renderUI(
			<List items={items.slice(0, 2)} variant="bare" getKey={(i) => i.id}>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>,
		)

		const root = bySlot(container, 'list')?.className ?? ''

		const row = bySlot(container, 'list-item')?.className ?? ''

		expect(root).toContain('density-gap-[1,1.5,2,2.5,3]')

		expect(root).not.toContain('divide-y')

		expect(row).not.toMatch(/(^|\s)(density-)?p[xy]?-/)
	})
})

describe('ListLabel', () => {
	it('renders with data-slot="list-label"', () => {
		const { container } = renderUI(<ListLabel>Alpha</ListLabel>)

		expect(bySlot(container, 'list-label')).toBeInTheDocument()

		expect(screen.getByText('Alpha')).toBeInTheDocument()
	})
})

describe('ListDescription', () => {
	it('renders with data-slot="list-description"', () => {
		const { container } = renderUI(<ListDescription>Help</ListDescription>)

		expect(bySlot(container, 'list-description')).toBeInTheDocument()

		expect(screen.getByText('Help')).toBeInTheDocument()
	})
})

describe('List keyboard reordering', () => {
	function renderList(onReorder: (next: Item[]) => void = () => {}) {
		return renderUI(
			<List items={items} getKey={(i) => i.id} onReorder={onReorder}>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>,
		)
	}

	it('describes the lift keys of the list, not the keys of dnd-kit', () => {
		const { container } = renderList()

		const row = getSlot(container, 'list-item')

		const instructions = ariaTarget(row, 'aria-describedby')

		expect(instructions).toHaveTextContent(intlEn.formatMessage(sortableMessages.liftInstructions))
	})

	it('gives an activatable row one Tab stop, on the content rather than the row', () => {
		const { container } = renderUI(
			<List items={items} getKey={(i) => i.id} onReorder={() => {}}>
				{(item) => <ListItem href={`/${item.id}`}>{item.label}</ListItem>}
			</List>,
		)

		const row = bySlot(container, 'list-item')

		const content = bySlot(container, 'list-item-content')

		// A link is focusable already, so the reorder keys ride it. Wiring the `<li>` as well put
		// two stops on every row: one that moved it, one that opened it, and nothing to tell them
		// apart. The row keeps the drag node and the transform, and takes no focus.
		expect(content).toHaveAttribute('tabindex')

		expect(row).not.toHaveAttribute('tabindex')

		expect(container.querySelectorAll('[tabindex]')).toHaveLength(items.length)
	})

	it('keeps one Tab stop on a link row that suppresses the interactive treatment', () => {
		const { container } = renderUI(
			<List items={items} getKey={(i) => i.id} onReorder={() => {}}>
				{(item) => (
					<ListItem href={`/${item.id}`} interactive={false}>
						{item.label}
					</ListItem>
				)}
			</List>,
		)

		// The prop sets only the treatment. The link stays focusable, so the stop stays on it.
		expect(bySlot(container, 'list-item-content')).toHaveAttribute('tabindex')

		expect(bySlot(container, 'list-item')).not.toHaveAttribute('tabindex')

		expect(container.querySelectorAll('[tabindex]')).toHaveLength(items.length)
	})

	it('keeps the stop on the row when its content only displays', () => {
		const { container } = renderUI(
			<List items={items} getKey={(i) => i.id} onReorder={() => {}}>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>,
		)

		// Nothing focusable inside a display-only row, so the `<li>` has to be the stop: there is
		// still exactly one per row.
		expect(bySlot(container, 'list-item')).toHaveAttribute('tabindex')

		expect(bySlot(container, 'list-item-content')).not.toHaveAttribute('tabindex')
	})

	it('reorders an activatable row from its content stop', () => {
		const onReorder = vi.fn()

		const { container } = renderUI(
			<List items={items} getKey={(i) => i.id} onReorder={onReorder}>
				{(item) => <ListItem href={`/${item.id}`}>{item.label}</ListItem>}
			</List>,
		)

		const content = allBySlot(container, 'list-item-content')[0] as HTMLElement

		content.focus()

		fireEvent.keyDown(content, { key: ' ' })
		fireEvent.keyDown(content, { key: 'ArrowDown' })

		expect(onReorder).toHaveBeenCalledWith([items[1], items[0], items[2]], {
			key: 'a',
			from: 0,
			to: 1,
		})
	})

	it('moves no item from the keyboard in a locked scope, and ends a lift that the lock finds', () => {
		const onReorder = vi.fn()

		const list = (locked: boolean) => (
			<ControlScope locked={locked}>
				<List items={items} getKey={(i) => i.id} onReorder={onReorder}>
					{(item) => <ListItem>{item.label}</ListItem>}
				</List>
			</ControlScope>
		)

		const { container, rerender } = renderUI(list(false))

		const [first, second] = allBySlot(container, 'list-item') as HTMLElement[]

		first?.focus()

		fireEvent.keyDown(first as HTMLElement, { key: ' ' })

		rerender(list(true))

		// The lock ended the lift, so the arrow moves the focus and not the item.
		fireEvent.keyDown(first as HTMLElement, { key: 'ArrowDown' })

		expect(document.activeElement).toBe(second)

		// Space lifts nothing while the lock holds.
		fireEvent.keyDown(second as HTMLElement, { key: ' ' })

		fireEvent.keyDown(second as HTMLElement, { key: 'ArrowUp' })

		expect(document.activeElement).toBe(first)

		expect(onReorder).not.toHaveBeenCalled()
	})

	it('keeps reordering when a consumer passes its own onKeyDown, and still runs theirs', () => {
		const onReorder = vi.fn()
		const onKeyDown = vi.fn()

		const { container } = renderUI(
			<List items={items} getKey={(i) => i.id} onReorder={onReorder}>
				{(item) => (
					<ListItem href={`/${item.id}`} onKeyDown={onKeyDown}>
						{item.label}
					</ListItem>
				)}
			</List>,
		)

		const content = allBySlot(container, 'list-item-content')[0] as HTMLElement

		content.focus()

		fireEvent.keyDown(content, { key: ' ' })
		fireEvent.keyDown(content, { key: 'ArrowDown' })

		// The row's stop and the consumer's props land on the same element, so a plain spread would
		// have let one silently win, and a consumer's `onKeyDown` quietly disabling reorder on that
		// row is a bug with nothing pointing at it.
		expect(onReorder).toHaveBeenCalledWith([items[1], items[0], items[2]], {
			key: 'a',
			from: 0,
			to: 1,
		})

		expect(onKeyDown).toHaveBeenCalledTimes(2)
	})

	it('keeps the content anchor when a consumer passes its own data-slot', () => {
		const { container } = renderUI(
			<List items={items} getKey={(i) => i.id} onReorder={() => {}}>
				{(item) => (
					<ListItem href={`/${item.id}`} data-slot="my-row">
						{item.label}
					</ListItem>
				)}
			</List>,
		)

		const links = Array.from(container.querySelectorAll('a'))

		links[0]?.focus()

		fireEvent.keyDown(links[0] as HTMLElement, { key: 'ArrowDown' })

		// The arrow keys find the next stop through the content anchor, so the
		// library writes it after the consumer spread (CONVENTIONS.md §3.9).
		expect(links[1]).toHaveFocus()

		expect(links[1]).toHaveAttribute('data-slot', 'list-item-content')
	})

	it('joins a consumer aria-describedby with the reorder instructions', () => {
		const { container } = renderUI(
			<List items={items} getKey={(i) => i.id} onReorder={() => {}}>
				{(item) => (
					<ListItem href={`/${item.id}`} aria-describedby="hint">
						{item.label}
					</ListItem>
				)}
			</List>,
		)

		const content = allBySlot(container, 'list-item-content')[0] as HTMLElement

		const ids = content.getAttribute('aria-describedby')?.split(' ') ?? []

		// The consumer id comes first, then the id of the reorder instructions.
		expect(ids).toHaveLength(2)

		expect(ids[0]).toBe('hint')

		expect(document.getElementById(ids[1] ?? '')).toHaveTextContent(
			intlEn.formatMessage(sortableMessages.liftInstructions),
		)
	})

	it('leaves keys from focusable descendants alone', () => {
		const onReorder = vi.fn()

		renderUI(
			<List items={items} getKey={(i) => i.id} onReorder={onReorder}>
				{(item) => (
					<ListItem>
						{item.label}
						<input aria-label={`edit ${item.label}`} />
					</ListItem>
				)}
			</List>,
		)

		const input = screen.getByLabelText('edit Alpha')

		input.focus()

		// Space/Arrow/Home/End bubbling from an inner control are the control's
		// own keys; they must not be treated as lift/reorder gestures (which
		// would also preventDefault the caret movement away).
		const spaceEvent = fireEvent.keyDown(input, { key: ' ' })

		fireEvent.keyDown(input, { key: 'ArrowDown' })

		fireEvent.keyDown(input, { key: 'Home' })

		expect(onReorder).not.toHaveBeenCalled()

		expect(document.activeElement).toBe(input)

		// Not preventDefault'd: the key reaches the input.
		expect(spaceEvent).toBe(true)
	})

	it.each([
		['focuses the next item on ArrowDown when not lifted', 0, 'ArrowDown', 1],
		['focuses the previous item on ArrowUp when not lifted', 1, 'ArrowUp', 0],
		['jumps to the first item on Home', 2, 'Home', 0],
		['jumps to the last item on End', 0, 'End', 2],
	])('%s', (_name, from, key, to) => {
		const { container } = renderList()

		const listItems = allBySlot(container, 'list-item')

		listItems[from]?.focus()

		fireEvent.keyDown(listItems[from] as HTMLElement, { key })

		expect(document.activeElement).toBe(listItems[to])
	})

	it.each([
		[
			'moves a lifted item down with ArrowDown and calls onReorder',
			0,
			'ArrowDown',
			['b', 'a', 'c'],
		],
		['moves a lifted item up with ArrowUp and calls onReorder', 2, 'ArrowUp', ['a', 'c', 'b']],
		['moves a lifted item to the start with Home', 2, 'Home', ['c', 'a', 'b']],
		['moves a lifted item to the end with End', 0, 'End', ['b', 'c', 'a']],
	])('%s', (_name, from, key, expected) => {
		const onReorder = vi.fn()

		const { container } = renderList(onReorder)

		const item = allBySlot(container, 'list-item')[from] as HTMLElement

		item.focus()

		fireEvent.keyDown(item, { key: ' ' })

		// Not prevented, the key would also scroll the page.
		expect(fireEvent.keyDown(item, { key })).toBe(false)

		expect(onReorder).toHaveBeenCalledOnce()

		expect(onReorder.mock.calls[0]?.[0].map((i: Item) => i.id)).toEqual(expected)
	})

	it('brackets a keyboard lift with onReorderStart and onReorderEnd, around its moves', () => {
		const log: string[] = []

		const { container } = renderUI(
			<List
				items={items}
				getKey={(i) => i.id}
				onReorder={(_next, { key, from, to }) => log.push(`reorder ${key} ${from}>${to}`)}
				onReorderStart={(key) => log.push(`start ${key}`)}
				onReorderEnd={(key) => log.push(`end ${key}`)}
			>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>,
		)

		const first = allBySlot(container, 'list-item')[0] as HTMLElement

		first.focus()

		fireEvent.keyDown(first, { key: ' ' })

		fireEvent.keyDown(first, { key: 'End' })

		fireEvent.keyDown(first, { key: 'Enter' })

		expect(log).toEqual(['start a', 'reorder a 0>2', 'end a'])
	})

	// The app owns `items`, so it can drop a row while the keyboard lifts it.
	it('ends the lift of a row that the app removes', () => {
		const log: string[] = []

		const render = (rows: Item[]) => (
			<List
				items={rows}
				getKey={(i) => i.id}
				onReorder={vi.fn()}
				onReorderStart={(key) => log.push(`start ${key}`)}
				onReorderEnd={(key) => log.push(`end ${key}`)}
			>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>
		)

		const { container, rerender } = renderUI(render(items))

		const first = allBySlot(container, 'list-item')[0] as HTMLElement

		first.focus()

		fireEvent.keyDown(first, { key: ' ' })

		rerender(render(items.slice(1)))

		expect(log).toEqual(['start a', 'end a'])
	})

	it('ends a keyboard lift when the list unmounts, and keeps its moves', () => {
		const log: string[] = []

		const { container, unmount } = renderUI(
			<List
				items={items}
				getKey={(i) => i.id}
				onReorder={(_next, { key, from, to }) => log.push(`reorder ${key} ${from}>${to}`)}
				onReorderStart={(key) => log.push(`start ${key}`)}
				onReorderEnd={(key) => log.push(`end ${key}`)}
			>
				{(item) => <ListItem>{item.label}</ListItem>}
			</List>,
		)

		const first = allBySlot(container, 'list-item')[0] as HTMLElement

		first.focus()

		fireEvent.keyDown(first, { key: ' ' })

		fireEvent.keyDown(first, { key: 'End' })

		unmount()

		expect(log).toEqual(['start a', 'reorder a 0>2', 'end a'])
	})

	it('ignores navigation when modifier keys are pressed', () => {
		const { container } = renderList()

		const first = allBySlot(container, 'list-item')[0] as HTMLElement

		first.focus()

		fireEvent.keyDown(first, { key: 'ArrowDown', shiftKey: true })

		expect(document.activeElement).toBe(first)
	})

	// Live-region assertions are split per action: the dependent keydowns fire
	// synchronously (each fireEvent is act-flushed) so the lifted state can't be
	// lost to an `await` yielding mid-sequence; only the final message is awaited.
	const firstItem = (container: HTMLElement) => {
		const el = allBySlot(container, 'list-item')[0] as HTMLElement

		el.focus()

		return el
	}

	it('announces the item name and position on lift', async () => {
		const first = firstItem(renderList().container)

		fireEvent.keyDown(first, { key: ' ' })

		await expectAnnouncement('Picked up Alpha, position 1 of 3', 'assertive')
	})

	it('announces the new position on a move', async () => {
		const first = firstItem(renderList().container)

		fireEvent.keyDown(first, { key: ' ' })

		fireEvent.keyDown(first, { key: 'ArrowDown' })

		await expectAnnouncement('Alpha moved to position 2 of 3', 'assertive')
	})

	it('announces the drop', async () => {
		const first = firstItem(renderList().container)

		fireEvent.keyDown(first, { key: ' ' })

		fireEvent.keyDown(first, { key: 'Enter' })

		await expectAnnouncement('Dropped Alpha, position 1 of 3', 'assertive')
	})
})

describe('List: static (non-interactive) mode', () => {
	it('gives duplicate primitive items distinct positional ids', () => {
		const { container } = renderUI(
			<List items={['draft', 'draft', 'sent']}>{(item) => <ListItem>{item}</ListItem>}</List>,
		)

		const ids = allBySlot(container, 'list-item').map((row) => row.getAttribute('data-item-id'))

		expect(ids).toEqual(['0', '1', '2'])
	})
})

describe('ListItem density', () => {
	// The row reads no context. Its padding is a stepped class, and the nearest
	// `data-density` scope selects the step in CSS. The card variants use the
	// uniform padding scale (`dan.space.scale.p`), and `plain` keeps a tighter px/py ratio.
	function firstItem(ui: Parameters<typeof renderUI>[0]) {
		const { container } = renderUI(ui)

		return present(bySlot(container, 'list-item'), 'list item')
	}

	const list = (variant?: 'plain') => (
		<List items={items} getKey={(i) => i.id} variant={variant}>
			{(item) => <ListItem>{item.label}</ListItem>}
		</List>
	)

	it('pads the card variant on the uniform scale', () => {
		expect(firstItem(list())).toHaveClass('density-p-[1.5,2.25,3,3.75,4.5]')
	})

	it('pads the plain variant on its tighter px/py ratio, with no uniform padding', () => {
		const item = firstItem(list('plain'))

		expect(item).toHaveClass('density-px-[1,1.5,2,2.5,3]', 'density-py-[0.5,1,1.5,2,2.5]')

		expect(item).not.toHaveClass('density-p-[1.5,2.25,3,3.75,4.5]')
	})

	it('follows the scope of a compact DensityProvider', () => {
		const item = firstItem(<DensityProvider density="compact">{list()}</DensityProvider>)

		expect(item.closest('[data-density]')).toHaveAttribute('data-density', 'sm')
	})
})

describe('the move menu of ListHandle', () => {
	function SortableList({
		onReorder,
		orientation,
		disabled,
	}: {
		onReorder?: (next: Item[], detail: ListReorderDetail) => void
		orientation?: 'vertical' | 'horizontal'
		disabled?: boolean
	}) {
		const [rows, setRows] = useState(items)

		return (
			<List
				items={rows}
				getKey={(item) => item.id}
				orientation={orientation}
				disabled={disabled}
				onReorder={
					onReorder &&
					((next: Item[], detail: ListReorderDetail) => {
						setRows(next)

						onReorder(next, detail)
					})
				}
			>
				{(item) => (
					<ListItem>
						<ListLabel>{item.label}</ListLabel>
					</ListItem>
				)}
			</List>
		)
	}

	const row = (container: HTMLElement, id: string) =>
		present(
			container.querySelector<HTMLElement>(`[data-slot="list-item"][data-item-id="${id}"]`),
			`row ${id}`,
		)

	async function openMenu(container: HTMLElement, id: string) {
		const user = setupUser()

		// A press through `userEvent` also arms the drag sensor, which keeps a
		// listener after the release.
		fireEvent.click(getSlot(row(container, id), 'list-handle'))

		return user
	}

	const order = (container: HTMLElement) =>
		allBySlot(container, 'list-item').map((item) => item.getAttribute('data-item-id'))

	it('names the handle "Move" and then the content of the row', () => {
		const { container } = renderUI(<SortableList onReorder={vi.fn()} />)

		const handle = getSlot(row(container, 'a'), 'list-handle')

		const [word, item] = handle.getAttribute('aria-labelledby')?.split(' ') ?? []

		expect(document.getElementById(word ?? '')).toHaveTextContent('Move')

		expect(document.getElementById(item ?? '')).toBe(
			getSlot(row(container, 'a'), 'list-item-content'),
		)
	})

	it('offers only the moves that change the place of the row', async () => {
		const { container } = renderUI(<SortableList onReorder={vi.fn()} />)

		await openMenu(container, 'a')

		expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
			'Move down',
			'Move to bottom',
		])
	})

	it('offers each move to a row in the middle', async () => {
		const { container } = renderUI(<SortableList onReorder={vi.fn()} />)

		await openMenu(container, 'b')

		expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
			'Move up',
			'Move down',
			'Move to top',
			'Move to bottom',
		])
	})

	it('names the moves of a horizontal list by the side and the end', async () => {
		const { container } = renderUI(<SortableList onReorder={vi.fn()} orientation="horizontal" />)

		await openMenu(container, 'b')

		expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
			'Move left',
			'Move right',
			'Move to start',
			'Move to end',
		])
	})

	it('moves the row one place and announces it as a keyboard step does', async () => {
		const onReorder = vi.fn()

		const { container } = renderUI(<SortableList onReorder={onReorder} />)

		const user = await openMenu(container, 'a')

		await user.click(screen.getByRole('menuitem', { name: 'Move down' }))

		expect(onReorder).toHaveBeenCalledTimes(1)

		expect(order(container)).toEqual(['b', 'a', 'c'])

		await expectAnnouncement('Alpha moved to position 2 of 3', 'assertive')
	})

	it('moves the row to the end of the list', async () => {
		const onReorder = vi.fn()

		const { container } = renderUI(<SortableList onReorder={onReorder} />)

		const user = await openMenu(container, 'a')

		await user.click(screen.getByRole('menuitem', { name: 'Move to bottom' }))

		expect(order(container)).toEqual(['b', 'c', 'a'])

		expect(onReorder).toHaveBeenCalledWith(expect.any(Array), { key: 'a', from: 0, to: 2 })
	})

	it('renders nothing in a list that cannot reorder', () => {
		const { container } = renderUI(<SortableList />)

		expect(allBySlot(container, 'list-handle')).toHaveLength(0)
	})

	it('shows a picture with no button in a disabled list', () => {
		const { container } = renderUI(<SortableList onReorder={vi.fn()} disabled />)

		const handle = getSlot(row(container, 'a'), 'list-handle')

		expect(handle.tagName).toBe('SPAN')

		expect(handle).toHaveAttribute('aria-hidden', 'true')

		expect(handle).toHaveAttribute('data-disabled')
	})

	it('names the physical side of each move in a right-to-left list', async () => {
		const { container } = renderUI(
			<div dir="rtl" style={{ direction: 'rtl' }}>
				<SortableList onReorder={vi.fn()} orientation="horizontal" />
			</div>,
		)

		await openMenu(container, 'a')

		expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
			'Move left',
			'Move to end',
		])
	})

	it('takes an aria-label in place of the name of the row', () => {
		renderUI(
			<List items={items} getKey={(item) => item.id} onReorder={vi.fn()}>
				{(item) => (
					<ListItem prefix={<ListHandle aria-label={`Sort ${item.id}`} />}>{item.label}</ListItem>
				)}
			</List>,
		)

		const handle = screen.getByRole('button', { name: 'Sort a' })

		expect(handle).not.toHaveAttribute('aria-labelledby')
	})

	it('shows the focus ring of the library on the handle', () => {
		const { container } = renderUI(<SortableList onReorder={vi.fn()} />)

		expect(getSlot(row(container, 'a'), 'list-handle')).toHaveClass(...sen.focus.inset)
	})

	it('opens no menu in a locked scope, and keeps the tab stop', async () => {
		const { container } = renderUI(
			<ControlScope locked>
				<SortableList onReorder={vi.fn()} />
			</ControlScope>,
		)

		await openMenu(container, 'a')

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()

		expect(getSlot(row(container, 'a'), 'list-handle')).toHaveAttribute('aria-disabled', 'true')
	})

	it('moves no row from a menu that stays open while a lock arrives', async () => {
		const onReorder = vi.fn()

		const { container, rerender } = renderUI(
			<ControlScope locked={false}>
				<SortableList onReorder={onReorder} />
			</ControlScope>,
		)

		const user = await openMenu(container, 'a')

		rerender(
			<ControlScope locked>
				<SortableList onReorder={onReorder} />
			</ControlScope>,
		)

		await user.click(screen.getByRole('menuitem', { name: 'Move down' }))

		expect(onReorder).not.toHaveBeenCalled()
	})
})
