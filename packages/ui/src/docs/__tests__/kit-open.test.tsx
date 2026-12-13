import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentType, ReactNode } from 'react'
import { MemoryRouter, RouterProvider, createMemoryRouter, useLocation } from 'react-router'
import { describe, expect, onTestFinished, vi } from 'vitest'
import { deferred } from '../../__tests__/helpers/deferred.ts'
import { FailBoundary } from '../../__tests__/helpers/fail-boundary.tsx'
import { it } from '../../__tests__/helpers/fake-clock.ts'
import { tick } from '../../__tests__/helpers/frames.ts'
import { getSlot } from '../../__tests__/helpers/slot-queries.ts'
import { useNavigationScroll } from '../app/use-navigation-scroll.ts'
import { ApiTable } from '../kit/api-table.tsx'
import { ExampleFrame } from '../kit/example/example.tsx'
import type { BarrelApi } from '../plugin/api.ts'
import type { ExampleCode, ExampleMeta } from '../plugin/examples.ts'

// An entry of the API reference loads the entry chunk. Its first load compiles
// `marked` and the Markdown of `ui`. This import loads it at collection, so a
// case times only its own work (CONVENTIONS.md §10.14).
import '../kit/api-entry.tsx'

// A panel that suspends opens empty, and React holds its content back for at
// least 300 ms. So "Show code" and an entry of the API reference open only
// when their content is loaded, and a panel never shows with no content.

/** Renders an example frame of `meta`, in `wrapper` when a case gives one. */
function renderFrame(meta: ExampleMeta, wrapper?: ComponentType<{ children: ReactNode }>) {
	return render(
		<ExampleFrame meta={meta}>
			<span>Instance</span>
		</ExampleFrame>,
		{ wrapper },
	)
}

describe('ExampleFrame', () => {
	it('opens "Show code" with the code in it when the code module loads', async () => {
		const code = deferred<ExampleCode>()

		const meta: ExampleMeta = {
			title: 'Basic',
			id: 'basic',
			files: ['basic.tsx'],
			code: () => code.promise,
		}

		const { container } = renderFrame(meta)

		const trigger = screen.getByRole('button', { name: 'Show code' })

		fireEvent.click(trigger)

		expect(container.querySelector('[data-slot="collapse-panel"]')).toBeNull()

		expect(trigger).toBeCollapsed()

		code.resolve({
			code: 'const answer = 42',
			highlight: {
				html: '<pre class="shiki"><code>const answer = 42</code></pre>',
				bg: '#0d1117',
				type: 'dark',
			},
		})

		const panel = await waitFor(() => getSlot(container, 'collapse-panel'))

		expect(panel.textContent).toContain('const answer = 42')
	})

	// A stale tab after a deploy: the chunk is gone, and only a reload gets it.
	it('gives a failed code load to the error boundary when the reader opens "Show code"', async () => {
		const code = deferred<ExampleCode>()

		const meta: ExampleMeta = {
			title: 'Basic',
			id: 'basic',
			files: ['basic.tsx'],
			code: () => code.promise,
		}

		renderFrame(meta, FailBoundary)

		const trigger = screen.getByRole('button', { name: 'Show code' })

		// React reports the error that the boundary catches.
		vi.spyOn(console, 'error').mockImplementation(() => {})

		// A load in the background that fails does nothing.
		fireEvent.pointerEnter(trigger)

		// The load fails inside `act`, so React renders each update of the failure
		// before the check.
		await act(async () => {
			code.reject(new Error('Failed to fetch dynamically imported module'))
		})

		expect(screen.queryByText('Failed')).toBeNull()

		fireEvent.click(trigger)

		expect(await screen.findByText('Failed')).not.toBeNull()
	})

	// The chunk forgets a failed load, so a load that failed in the background,
	// such as on a bad network, does not stop a later open.
	it('loads the code again when the reader opens "Show code" after a failed background load', async () => {
		const code = deferred<ExampleCode>()

		const load = vi
			.fn<() => Promise<ExampleCode>>()
			.mockRejectedValueOnce(new Error('Failed to fetch dynamically imported module'))
			.mockReturnValue(code.promise)

		const meta: ExampleMeta = { title: 'Basic', id: 'basic', files: ['basic.tsx'], code: load }

		const { container } = renderFrame(meta)

		const trigger = screen.getByRole('button', { name: 'Show code' })

		await act(async () => {
			fireEvent.pointerEnter(trigger)
		})

		fireEvent.click(trigger)

		code.resolve({
			code: 'const answer = 42',
			highlight: {
				html: '<pre class="shiki"><code>const answer = 42</code></pre>',
				bg: '#0d1117',
				type: 'dark',
			},
		})

		const panel = await waitFor(() => getSlot(container, 'collapse-panel'))

		expect(panel.textContent).toContain('const answer = 42')
	})

	// Safari has no `requestIdleCallback`. The kit starts its idle work at once
	// there, and not after the delay of the idle loads of `ui`.
	it('starts the code load at once in a browser with no requestIdleCallback', async ({ clock }) => {
		// The setup restores the stub after the test.
		vi.stubGlobal('requestIdleCallback', undefined)

		const load = vi.fn(() => new Promise<ExampleCode>(() => {}))

		renderFrame({ title: 'Basic', id: 'basic', files: ['basic.tsx'], code: load })

		expect(load).not.toHaveBeenCalled()

		await clock.advance(1)

		expect(load).toHaveBeenCalledOnce()
	})
})

/** Renders the API reference of `api` on a page at `path`, which can hold a hash. */
function renderTable(api: BarrelApi, path = '/thing') {
	render(
		<MemoryRouter initialEntries={[path]}>
			<ApiTable api={api} />
		</MemoryRouter>,
	)
}

const THING: BarrelApi = {
	Thing: {
		name: 'Thing',
		props: [{ name: 'size', type: 'string', description: 'The size.' }],
		events: [],
	},
}

describe('ApiTable', () => {
	// On a right-to-left page with no `dir`, the name shows as `</ Thing>`.
	it('keeps the name in the trigger left to right', () => {
		renderTable(THING)

		const name = screen.getByRole('button', { name: '<Thing />' }).querySelector('[translate="no"]')

		expect(name?.textContent).toBe('<Thing />')

		expect(name?.getAttribute('dir')).toBe('ltr')
	})

	it('opens an entry with its props in it', async () => {
		renderTable(THING)

		fireEvent.click(screen.getByRole('button', { name: '<Thing />' }))

		const panel = await screen.findByRole('region', { name: '<Thing />' })

		expect(panel.textContent).toContain('size')
	})

	// Before the chunk loads, both clicks start from the same value, and each
	// applies only the entry that it opened.
	it('opens each entry that the reader clicks before the chunk loads', async () => {
		renderTable({
			First: { name: 'First', props: [], events: [] },
			Second: { name: 'Second', props: [], events: [] },
		})

		fireEvent.click(screen.getByRole('button', { name: '<First />' }))

		fireEvent.click(screen.getByRole('button', { name: '<Second />' }))

		expect(await screen.findByRole('region', { name: '<First />' })).not.toBeNull()

		expect(screen.getByRole('region', { name: '<Second />' })).not.toBeNull()
	})
	// A link to a prop names an element in a closed entry, so the browser
	// cannot scroll to it. When the chunk is loaded at the mount, the entry
	// opens in the first render and the shell scrolls to the prop; else the
	// table scrolls to it when the entry opens. Either way, one scroll.
	it('opens the entry that the hash names, and scrolls to the prop', async () => {
		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')

		// The shell reads the hash of the load from the window.
		const { href } = window.location

		window.history.replaceState(null, '', '/thing#api-Thing-size')

		onTestFinished(() => window.history.replaceState(null, '', href))

		function Shell() {
			useNavigationScroll('/thing')

			return <ApiTable api={THING} />
		}

		render(
			<MemoryRouter initialEntries={['/thing#api-Thing-size']}>
				<Shell />
			</MemoryRouter>,
		)

		await screen.findByRole('region', { name: '<Thing />' })

		// The row scrolls when it mounts, and again when the entry has opened to
		// its full height. The order of the two depends on the load of the entry,
		// so the test counts no scrolls. Each scroll goes to the prop.
		await waitFor(() => expect(scroll).toHaveBeenCalled())

		expect(new Set(scroll.mock.contexts)).toEqual(
			new Set([document.getElementById('api-Thing-size')]),
		)
	})

	// A move back to a new page restores the scroll in the commit of the move.
	// When the entry of the hash opened after that commit, the table then
	// scrolled to the hash and lost the scroll of the reader.
	it('keeps the scroll of the reader on a move back to the hash of an entry', async ({
		signal,
	}) => {
		function Shell() {
			const { pathname } = useLocation()

			useNavigationScroll(pathname)

			return pathname === '/thing' && <ApiTable api={THING} />
		}

		// jsdom does no layout, so a scroll of the page only sets its scroll.
		const page = { top: 0 }

		vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => page.top)

		vi.spyOn(window, 'scrollTo').mockImplementation(((_x: number, top: number) => {
			page.top = top
		}) as typeof window.scrollTo)

		const router = createMemoryRouter([{ path: '*', Component: Shell }], {
			initialEntries: ['/other'],
		})

		onTestFinished(() => router.dispose())

		render(<RouterProvider router={router} />)

		await act(() => router.navigate('/thing#api-Thing-size'))

		await screen.findByRole('link', { name: 'size' })

		page.top = 900

		window.dispatchEvent(new Event('scroll'))

		await act(() => router.navigate('/other'))

		signal.throwIfAborted()

		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')

		await act(() => router.navigate(-1))

		await screen.findByRole('link', { name: 'size' })

		// One task, so that an entry that opens after the commit is open.
		await act(() => tick())

		expect(page.top).toBe(900)

		expect(scroll).not.toHaveBeenCalled()
	})

	// The table keeps no open state for each entry of the history, so a move
	// back on the same page leaves the entries as they are.
	it('keeps a closed entry closed on a move back on the same page', async ({ signal }) => {
		const router = createMemoryRouter([{ path: '/thing', element: <ApiTable api={THING} /> }], {
			initialEntries: ['/thing'],
		})

		onTestFinished(() => router.dispose())

		render(<RouterProvider router={router} />)

		await act(() => router.navigate('/thing#api-Thing-size'))

		await screen.findByRole('link', { name: 'size' })

		fireEvent.click(screen.getByRole('button', { name: '<Thing />' }))

		await waitFor(() => expect(screen.queryByRole('region', { name: '<Thing />' })).toBeNull())

		await act(() => router.navigate('/thing'))

		signal.throwIfAborted()

		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')

		await act(() => router.navigate(-1))

		// One task, so that an entry that the move opens is open.
		await act(() => tick())

		expect(screen.queryByRole('region', { name: '<Thing />' })).toBeNull()

		expect(scroll).not.toHaveBeenCalled()
	})

	// A pick in the search, or a link in the page, can go to the hash that the
	// location has already. The router replaces the entry with the same hash.
	it('opens the entry again on a navigation to the same hash after the reader closed it', async () => {
		const router = createMemoryRouter([{ path: '/thing', element: <ApiTable api={THING} /> }], {
			initialEntries: ['/thing#api-Thing-size'],
		})

		onTestFinished(() => router.dispose())

		render(<RouterProvider router={router} />)

		await screen.findByRole('region', { name: '<Thing />' })

		fireEvent.click(screen.getByRole('button', { name: '<Thing />' }))

		await waitFor(() => expect(screen.queryByRole('region', { name: '<Thing />' })).toBeNull())

		await act(() => router.navigate('/thing#api-Thing-size', { replace: true }))

		expect(await screen.findByRole('region', { name: '<Thing />' })).not.toBeNull()
	})

	// A pick in the search gives the focus back to the opener of the palette.
	// The prop is not on the page until its entry opens, so the table moves the
	// focus when it scrolls to the prop.
	it('focuses the link of the prop after a navigation, and not after a load', async () => {
		const router = createMemoryRouter([{ path: '/thing', element: <ApiTable api={THING} /> }], {
			initialEntries: ['/thing', '/thing#api-Thing-size'],
			initialIndex: 1,
		})

		onTestFinished(() => router.dispose())

		render(<RouterProvider router={router} />)

		await screen.findByRole('region', { name: '<Thing />' })

		await waitFor(() => expect(document.getElementById('api-Thing-size')).not.toBeNull())

		expect(document.activeElement).toBe(document.body)

		const trigger = screen.getByRole('button', { name: '<Thing />' })

		fireEvent.click(trigger)

		await waitFor(() => expect(screen.queryByRole('region', { name: '<Thing />' })).toBeNull())

		trigger.focus()

		await act(() => router.navigate('/thing#api-Thing-size', { replace: true }))

		const link = await screen.findByRole('link', { name: 'size' })

		await waitFor(() => expect(document.activeElement).toBe(link))
	})

	it('keeps each entry closed when the hash names no entry of the barrel', async () => {
		renderTable(THING, '/thing#api-Other-size')

		// Wait for the entry chunk, and then one task, so that an entry that the
		// load opens is open.
		await act(async () => {
			await import('../kit/api-entry.tsx')

			await tick()
		})

		expect(screen.queryByRole('region', { name: '<Thing />' })).toBeNull()
	})
})
