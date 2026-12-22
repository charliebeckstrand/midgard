import { MotionGlobalConfig } from 'motion'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { ChatListItem } from '../../modules/chat'
import { OffcanvasContext } from '../../primitives/offcanvas'
import { UIProvider } from '../../providers/ui'
import { bySlot, fireEvent, getSlot, renderUI, screen, setupUser, waitFor } from '../helpers'

describe('ChatListItem', () => {
	it('renders the title and preview', () => {
		renderUI(<ChatListItem title="Project kickoff" preview="Let me help you plan" />)

		expect(screen.getByText('Project kickoff')).toBeInTheDocument()

		expect(screen.getByText('Let me help you plan')).toBeInTheDocument()
	})

	it('renders a select button that calls onSelect', async () => {
		const onSelect = vi.fn()

		renderUI(<ChatListItem title="Bug investigation" onSelect={onSelect} />)

		await setupUser().click(screen.getByRole('button', { name: 'Bug investigation' }))

		expect(onSelect).toHaveBeenCalledOnce()
	})

	it('renders a select link with href, which marks the current page with aria-current="page"', () => {
		const { container } = renderUI(
			<ChatListItem title="Bug investigation" href="/chat/1" current />,
		)

		const link = screen.getByRole('link', { name: 'Bug investigation' })

		expect(link).toHaveAttribute('href', '/chat/1')

		expect(link).toHaveAttribute('aria-current', 'page')

		// The link takes the overlay, so a press on the row chrome follows it.
		expect(link).toHaveClass('after:absolute')

		expect(bySlot(container, 'chat-list-item')).toHaveAttribute('data-current')
	})

	it('reads the current state of a link from the pathname of UIProvider', () => {
		renderUI(
			<UIProvider pathname="/chat/2">
				<ChatListItem title="One" href="/chat/1" />
				<ChatListItem title="Two" href="/chat/2" />
			</UIProvider>,
		)

		expect(screen.getByRole('link', { name: 'One' })).not.toHaveAttribute('aria-current')

		expect(screen.getByRole('link', { name: 'Two' })).toHaveAttribute('aria-current', 'page')
	})

	it.each([
		['link', { href: '#one' }],
		['button', { onSelect: () => {} }],
	] as const)('closes an enclosing drawer once on a click of the select %s', (role, props) => {
		const close = vi.fn()

		renderUI(
			<OffcanvasContext value={{ close }}>
				<ChatListItem title="One" {...props} />
			</OffcanvasContext>,
		)

		fireEvent.click(screen.getByRole(role, { name: 'One' }))

		expect(close).toHaveBeenCalledOnce()
	})

	it('keeps an enclosing drawer open when closeOnSelect is false', () => {
		const close = vi.fn()

		renderUI(
			<OffcanvasContext value={{ close }}>
				<ChatListItem title="One" onSelect={() => {}} closeOnSelect={false} />
			</OffcanvasContext>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'One' }))

		expect(close).not.toHaveBeenCalled()
	})

	// A Ctrl or Meta click opens the link in a new tab, so the page keeps its selection and its drawer.
	it.each([['Ctrl', { ctrlKey: true }] as const, ['Meta', { metaKey: true }] as const])(
		'neither selects nor closes the drawer on a %s click on a link',
		(_name, modifier) => {
			const close = vi.fn()

			const onSelect = vi.fn()

			renderUI(
				<OffcanvasContext value={{ close }}>
					<ChatListItem title="One" href="#one" onSelect={onSelect} />
				</OffcanvasContext>,
			)

			fireEvent.click(screen.getByRole('link', { name: 'One' }), modifier)

			expect(onSelect).not.toHaveBeenCalled()

			expect(close).not.toHaveBeenCalled()
		},
	)

	it('calls onSelect on a plain click of a link', () => {
		const onSelect = vi.fn()

		renderUI(<ChatListItem title="One" href="#one" onSelect={onSelect} />)

		fireEvent.click(screen.getByRole('link', { name: 'One' }))

		expect(onSelect).toHaveBeenCalledOnce()
	})

	it('gives the select control a pointer cursor', () => {
		const { container } = renderUI(<ChatListItem title="Bug investigation" onSelect={vi.fn()} />)

		expect(bySlot(container, 'chat-list-item-select')).toHaveClass('cursor-pointer')
	})

	it('stretches the select hit area across the row chrome', () => {
		const { container } = renderUI(<ChatListItem title="Bug investigation" onSelect={vi.fn()} />)

		// A pointer-capturing `::after` overlays the whole row so clicking the
		// padding or gap still selects.
		expect(bySlot(container, 'chat-list-item-select')).toHaveClass(
			'after:absolute',
			'after:inset-0',
		)
	})

	it('keeps action controls above the select overlay', () => {
		const { container } = renderUI(
			<ChatListItem
				title="With actions"
				onSelect={vi.fn()}
				actions={<button type="button">Delete</button>}
			/>,
		)

		expect(bySlot(container, 'chat-list-item-actions')).toHaveClass('relative', 'z-10')
	})

	it('renders a static, non-interactive title with no select overlay when onSelect is omitted', () => {
		const { container } = renderUI(<ChatListItem title="Read only" />)

		expect(screen.queryByRole('button')).not.toBeInTheDocument()

		const select = bySlot(container, 'chat-list-item-select')

		expect(select?.tagName).toBe('SPAN')

		expect(select).not.toHaveClass('after:absolute')
	})

	it('marks the current conversation with aria-current and data-current', () => {
		const { container } = renderUI(<ChatListItem title="Active" current onSelect={vi.fn()} />)

		expect(bySlot(container, 'chat-list-item')).toHaveAttribute('data-current')

		expect(screen.getByRole('button', { name: 'Active' })).toHaveAttribute('aria-current', 'true')
	})

	it('marks a static current row with aria-current', () => {
		const { container } = renderUI(<ChatListItem title="Active" current />)

		expect(bySlot(container, 'chat-list-item-select')).toHaveAttribute('aria-current', 'true')
	})

	it('mounts a mark for the current conversation only', () => {
		const current = renderUI(<ChatListItem title="Active" current onSelect={vi.fn()} />)

		expect(bySlot(current.container, 'mark')).toBeInTheDocument()

		const inactive = renderUI(<ChatListItem title="Inactive" onSelect={vi.fn()} />)

		expect(bySlot(inactive.container, 'mark')).not.toBeInTheDocument()
	})

	it.each(['pointerUp', 'pointerLeave'] as const)(
		'dips the mark on a press until %s, and calls the handlers of the consumer',
		async (release) => {
			MotionGlobalConfig.skipAnimations = true

			onTestFinished(() => {
				MotionGlobalConfig.skipAnimations = false
			})

			const onPointerDown = vi.fn()

			// A handler that prevents the default does not keep the dip on the mark.
			const onRelease = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())

			const { container } = renderUI(
				<ChatListItem
					title="Active"
					current
					onSelect={() => {}}
					onPointerDown={onPointerDown}
					onPointerUp={onRelease}
					onPointerLeave={onRelease}
				/>,
			)

			const row = getSlot(container, 'chat-list-item')

			const mark = getSlot(container, 'mark')

			fireEvent.pointerDown(row)

			await waitFor(() => expect(mark.style.scale).toBe('0.99'))

			expect(onPointerDown).toHaveBeenCalledOnce()

			fireEvent[release](row)

			await waitFor(() => expect(mark.style.scale).toBe(''))

			expect(onRelease).toHaveBeenCalledOnce()
		},
	)

	it('does not dip the mark when the consumer prevents the default of the press', async () => {
		MotionGlobalConfig.skipAnimations = true

		onTestFinished(() => {
			MotionGlobalConfig.skipAnimations = false
		})

		const { container } = renderUI(
			<ChatListItem title="Active" current onPointerDown={(event) => event.preventDefault()} />,
		)

		fireEvent.pointerDown(getSlot(container, 'chat-list-item'))

		// A dip writes its scale in a later frame.
		await new Promise((resolve) => setTimeout(resolve, 100))

		expect(getSlot(container, 'mark').style.scale).toBe('')
	})

	it('re-draws the focus ring on the mark of the current row', () => {
		const { container } = renderUI(<ChatListItem title="Active" current onSelect={vi.fn()} />)

		// The row's own ring paints beneath the indicator's opaque fill, so the
		// focused current row re-draws the ring on the indicator.
		expect(bySlot(container, 'mark')?.className).toContain('group-has-[>:focus-visible]:ring-2')
	})

	it('keeps actions as a sibling of the select button', () => {
		const { container } = renderUI(
			<ChatListItem
				title="With actions"
				onSelect={vi.fn()}
				actions={<button type="button">Delete</button>}
			/>,
		)

		const actions = bySlot(container, 'chat-list-item-actions')

		expect(actions).toBeInTheDocument()

		// The delete control is a sibling of the select button, never nested inside it.
		const select = bySlot(container, 'chat-list-item-select')

		expect(select?.contains(screen.getByRole('button', { name: 'Delete' }))).toBe(false)
	})
})
