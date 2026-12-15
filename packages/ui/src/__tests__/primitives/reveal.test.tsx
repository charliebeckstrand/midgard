import { describe, expect, it, vi } from 'vitest'
import { Reveal } from '../../primitives/reveal'
import {
	expectAnnouncement,
	flushAnnouncer,
	getSlot,
	liveRegion,
	renderUI,
	screen,
} from '../helpers'
import { hydrateServerRender } from '../helpers/hydrate'

describe('Reveal', () => {
	it('renders children content', () => {
		renderUI(
			<Reveal loading={false} fallback={<span>Loading...</span>}>
				<span>Real content</span>
			</Reveal>,
		)

		expect(screen.getByText('Real content')).toBeInTheDocument()
	})

	it('renders both the fallback and children', () => {
		renderUI(
			<Reveal loading fallback={<span>Placeholder</span>}>
				<span>Children</span>
			</Reveal>,
		)

		expect(screen.getByText('Placeholder')).toBeInTheDocument()

		expect(screen.getByText('Children')).toBeInTheDocument()
	})

	it('sets aria-hidden on the fallback when loaded', () => {
		const reveal = (loading: boolean) => (
			<Reveal loading={loading} fallback={<span>P</span>}>
				<span>C</span>
			</Reveal>
		)

		const { rerender } = renderUI(reveal(true))

		rerender(reveal(false))

		const fallback = screen.getByText('P').parentElement

		expect(fallback).toHaveAttribute('aria-hidden', 'true')
	})

	// The server markup and the hydration render agree, so no render follows
	// the hydration.
	it('renders no fallback for a reveal that mounts loaded, on the server and after hydration', () => {
		const reveal = (
			<Reveal loading={false} fallback={<span>P</span>}>
				<span>C</span>
			</Reveal>
		)

		const { html, container, onRecoverableError, consoleError } = hydrateServerRender(reveal)

		expect(html).not.toContain('>P<')

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		expect(container).not.toHaveTextContent('P')
	})

	it('mounts the fallback when loading first turns on', () => {
		const reveal = (loading: boolean) => (
			<Reveal loading={loading} fallback={<span>P</span>}>
				<span>C</span>
			</Reveal>
		)

		const { rerender } = renderUI(reveal(false))

		rerender(reveal(true))

		expect(screen.getByText('P').parentElement).toHaveAttribute('aria-hidden', 'false')
	})

	it('writes its skeleton fill on the fallback layer', () => {
		renderUI(
			<Reveal loading skeleton="aurora" fallback={<span>P</span>}>
				<span>C</span>
			</Reveal>,
		)

		expect(screen.getByText('P').parentElement).toHaveAttribute('data-skeleton', 'aurora')
	})

	it('writes no fill mark without a skeleton fill', () => {
		renderUI(
			<Reveal loading fallback={<span>P</span>}>
				<span>C</span>
			</Reveal>,
		)

		expect(screen.getByText('P').parentElement).not.toHaveAttribute('data-skeleton')
	})
})

describe('Reveal onRevealComplete', () => {
	const reveal = (props: { loading: boolean; onRevealComplete: () => void }) => (
		<Reveal fallback={<span>P</span>} {...props}>
			<span>Real content</span>
		</Reveal>
	)

	it('reports the settle, and rests the fallback in a hidden Activity, once the fallback has faded out', () => {
		const onRevealComplete = vi.fn()

		const { rerender } = renderUI(reveal({ loading: true, onRevealComplete }))

		expect(onRevealComplete).not.toHaveBeenCalled()

		rerender(reveal({ loading: false, onRevealComplete }))

		expect(onRevealComplete).toHaveBeenCalledOnce()

		expect(screen.getByText('P').parentElement).not.toBeVisible()
	})

	it('says nothing for the return to loading, which lands on the same handler', () => {
		const onRevealComplete = vi.fn()

		const { rerender } = renderUI(reveal({ loading: true, onRevealComplete }))

		rerender(reveal({ loading: false, onRevealComplete }))

		rerender(reveal({ loading: true, onRevealComplete }))

		expect(onRevealComplete).toHaveBeenCalledOnce()
	})

	it('says nothing for a reveal that mounts already loaded', () => {
		const onRevealComplete = vi.fn()

		renderUI(reveal({ loading: false, onRevealComplete }))

		expect(onRevealComplete).not.toHaveBeenCalled()
	})

	it('marks the root busy only while loading', () => {
		const { container, rerender } = renderUI(
			<Reveal loading fallback={<span>P</span>}>
				<span>C</span>
			</Reveal>,
		)

		const root = getSlot(container, 'reveal')

		expect(root).toHaveAttribute('aria-busy', 'true')

		rerender(
			<Reveal loading={false} fallback={<span>P</span>}>
				<span>C</span>
			</Reveal>,
		)

		expect(root).not.toHaveAttribute('aria-busy')
	})

	it('announces nothing without a loadingLabel', async () => {
		renderUI(
			<Reveal loading fallback={<span>P</span>}>
				<span>C</span>
			</Reveal>,
		)

		// Wait past the announcer's first write, then confirm nothing was written.
		await flushAnnouncer()

		// Lazily created on first announce; absent means nothing was announced.
		expect(liveRegion()?.textContent ?? '').toBe('')
	})

	it('announces the loadingLabel through the shared announcer each time loading starts', async () => {
		const { rerender } = renderUI(
			<Reveal loading loadingLabel="Loading orders" fallback={<span>P</span>}>
				<span>C</span>
			</Reveal>,
		)

		await expectAnnouncement('Loading orders')

		// The reveal renders no live region of its own.
		expect(getSlot(document.body, 'reveal').querySelector('[role="status"]')).toBeNull()

		liveRegion()?.replaceChildren()

		rerender(
			<Reveal loading={false} loadingLabel="Loading orders" fallback={<span>P</span>}>
				<span>C</span>
			</Reveal>,
		)

		await Promise.resolve()

		expect(liveRegion()?.textContent).toBe('')

		rerender(
			<Reveal loading loadingLabel="Loading orders" fallback={<span>P</span>}>
				<span>C</span>
			</Reveal>,
		)

		await expectAnnouncement('Loading orders')
	})
})
