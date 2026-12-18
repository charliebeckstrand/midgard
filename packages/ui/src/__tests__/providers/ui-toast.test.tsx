import { describe, expect, it, vi } from 'vitest'
import { Toast, ToastProvider, useToast } from '../../components/toast'
import { toastModule } from '../../components/toast/toast-loader'
import { UIProvider } from '../../providers/ui'
import { act, attach, renderUI, screen, waitFor } from '../helpers'

// The provider loads its viewport in idle time, or on the first toast when that
// comes first, so each check of the viewport waits for it. The setup loads the
// viewport before each file (`helpers/lazy-modules.ts`).

const viewports = () => document.querySelectorAll('[data-slot="toast-viewport"]')

/** Renders a probe that gives back the `toast` function of the nearest queue. */
function Probe({ held }: { held: { toast?: ReturnType<typeof useToast>['toast'] } }) {
	held.toast = useToast().toast

	return null
}

describe('UIProvider toast', () => {
	it('gives useToast a queue and a viewport with no setup', async () => {
		const held: { toast?: ReturnType<typeof useToast>['toast'] } = {}

		renderUI(
			<UIProvider>
				<Probe held={held} />
			</UIProvider>,
		)

		act(() => {
			held.toast?.({ title: 'Saved', severity: 'success' })
		})

		expect(await screen.findByText('Saved')).toBeInTheDocument()

		expect(viewports()).toHaveLength(1)
	})

	it('portals the viewport into the container of the provider', async () => {
		const target = attach(document.createElement('div'))

		const held: { toast?: ReturnType<typeof useToast>['toast'] } = {}

		renderUI(
			<UIProvider portalContainer={target}>
				<Probe held={held} />
			</UIProvider>,
		)

		act(() => {
			held.toast?.({ title: 'Saved' })
		})

		await waitFor(() => expect(target.querySelector('[data-slot="toast-viewport"]')).not.toBeNull())
	})

	it('loads its viewport in idle time, and mounts it empty before the first toast', async () => {
		// The setup loads the viewport before each file, as the idle load of a
		// page does, so the case reads the start of that load.
		const idle = vi.spyOn(toastModule, 'idle')

		renderUI(
			<UIProvider>
				<span />
			</UIProvider>,
		)

		expect(idle).toHaveBeenCalledOnce()

		await waitFor(() => expect(viewports()).toHaveLength(1))

		expect(viewports()[0]?.querySelectorAll('li')).toHaveLength(0)
	})

	it('loads its viewport at once on the first toast before the idle load', () => {
		// The setup loads the viewport before each file, so the case stands in for
		// a page that has not loaded it.
		vi.spyOn(toastModule, 'read').mockReturnValue(null)

		const load = vi.spyOn(toastModule, 'load')

		const held: { toast?: ReturnType<typeof useToast>['toast'] } = {}

		renderUI(
			<UIProvider>
				<Probe held={held} />
			</UIProvider>,
		)

		expect(load).not.toHaveBeenCalled()

		act(() => {
			held.toast?.({ title: 'Saved' })
		})

		expect(load).toHaveBeenCalledOnce()
	})

	it('gives the position of its toast prop to the viewport', async () => {
		renderUI(
			<>
				<UIProvider toast={{ position: 'top' }}>
					<span />
				</UIProvider>
				<ToastProvider>
					<Toast position="top" />
				</ToastProvider>
			</>,
		)

		await waitFor(() => expect(viewports()).toHaveLength(2))

		const [host, direct] = [...viewports()]

		expect(host?.className).toBe(direct?.className)
	})

	it('applies the max of its toast prop', async () => {
		const held: { toast?: ReturnType<typeof useToast>['toast'] } = {}

		renderUI(
			<UIProvider toast={{ max: 1, duration: 60_000 }}>
				<Probe held={held} />
			</UIProvider>,
		)

		act(() => {
			held.toast?.({ title: 'First' })

			held.toast?.({ title: 'Second' })
		})

		await waitFor(() => expect(viewports()[0]?.querySelectorAll('li')).toHaveLength(1))

		expect(viewports()[0]).toHaveTextContent('Second')
	})

	it('mounts one queue and one viewport, at the outermost provider', async () => {
		const held: { toast?: ReturnType<typeof useToast>['toast'] } = {}

		renderUI(
			<UIProvider>
				<UIProvider pathname="/inner">
					<Probe held={held} />
				</UIProvider>
			</UIProvider>,
		)

		act(() => {
			held.toast?.({ title: 'Nested' })
		})

		expect(await screen.findByText('Nested')).toBeInTheDocument()

		expect(viewports()).toHaveLength(1)
	})

	it('lets a ToastProvider in the subtree keep a queue of its own', async () => {
		const held: { toast?: ReturnType<typeof useToast>['toast'] } = {}

		renderUI(
			<UIProvider>
				<ToastProvider>
					<Probe held={held} />
					<Toast />
				</ToastProvider>
			</UIProvider>,
		)

		act(() => {
			held.toast?.({ title: 'Local' })
		})

		await act(async () => {})

		// The queue of the provider gets no toast, so its viewport, if the idle
		// load mounted it, holds no toast.
		const [local, ...others] = [...viewports()].sort(
			(a, b) => b.querySelectorAll('li').length - a.querySelectorAll('li').length,
		)

		expect(local).toHaveTextContent('Local')

		for (const viewport of others) expect(viewport.querySelectorAll('li')).toHaveLength(0)
	})
})
