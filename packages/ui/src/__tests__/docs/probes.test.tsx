import { act } from '@testing-library/react'
import { Activity, Suspense, use } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { describe, expect, it, onTestFinished } from 'vitest'
import { CONTENT_HYDRATED } from '../../../scripts/docs/probes'
import { attach } from '../helpers/attach'
import { hydrate, serverMarkup } from '../helpers/hydrate'

/** A promise that never settles, so a boundary that reads it on the client stays dehydrated. */
const NEVER = new Promise<never>(() => {})

/** Runs the probe in the document, as `page.waitForFunction` runs it in a page. */
function contentHydrated(): boolean {
	return new Function(`return ${CONTENT_HYDRATED}`)() as boolean
}

/** A part that renders on the server, and that suspends on the client. */
function Held({ client }: { client: boolean }) {
	if (client) use(NEVER)

	return <button type="button">Expand</button>
}

/**
 * A main region with a boundary whose first content is a nested boundary of
 * text only, and an Activity boundary.
 */
function Content({ client }: { client: boolean }) {
	return (
		<main>
			<Suspense fallback={null}>
				<Suspense fallback={null}>Revenue</Suspense>
				<Held client={client} />
			</Suspense>

			<Activity mode="visible">
				<button type="button">View data</button>
			</Activity>
		</main>
	)
}

describe('CONTENT_HYDRATED', () => {
	it('is false while each boundary holds the prerendered markup', () => {
		attach(serverMarkup(<Content client={false} />))

		expect(contentHydrated()).toBe(false)
	})

	it('is false while a boundary whose first content is text has not hydrated', async () => {
		const container = attach(serverMarkup(<Content client={false} />))

		// The held part suspends, so the hydration runs in an `act` that the case awaits.
		const root = await act(async () => hydrateRoot(container, <Content client />))

		onTestFinished(() => act(() => root.unmount()))

		expect(contentHydrated()).toBe(false)
	})

	it('is false while a part after the first element of a boundary has not hydrated', async () => {
		const content = (client: boolean) => (
			<main>
				<Suspense fallback={null}>
					<h2>Units</h2>
					<Held client={client} />
				</Suspense>
			</main>
		)

		const container = attach(serverMarkup(content(false)))

		// The heading gets its fiber when the hydration renders it, before the held part stops the boundary.
		const root = await act(async () => hydrateRoot(container, content(true)))

		onTestFinished(() => act(() => root.unmount()))

		expect(contentHydrated()).toBe(false)
	})

	it('is true when each boundary of the main region has hydrated', () => {
		const container = attach(serverMarkup(<Content client={false} />))

		hydrate(container, <Content client={false} />)

		expect(contentHydrated()).toBe(true)
	})

	it('is false while only an Activity boundary has not hydrated', () => {
		attach(
			serverMarkup(
				<main>
					<Activity mode="visible">
						<button type="button">View data</button>
					</Activity>
				</main>,
			),
		)

		expect(contentHydrated()).toBe(false)
	})

	it('is true on a page with no main region', () => {
		attach(serverMarkup(<Suspense fallback={null}>Revenue</Suspense>))

		expect(contentHydrated()).toBe(true)
	})
})
