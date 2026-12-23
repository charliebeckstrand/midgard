import type { ReactElement } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import SecurityPage from '../../app/(signed-in)/(dashboard)/security/page'
import UserDetailsPage from '../../app/(signed-in)/(dashboard)/users/[userId]/page'
import AccountPage from '../../app/(signed-in)/account/page'

// Each read stays pending, so each page shows only its loading state.
const pending = vi.hoisted(() => () => new Promise<never>(() => {}))

vi.mock('auth', () => ({
	bifrost: { GET: pending },
	getSignInProviders: pending,
	requireGateway: pending,
	requireSession: pending,
}))

/** Puts the markup of the page into the document, with its loading state in place of the data. */
async function renderLoading(page: ReactElement) {
	const controller = new AbortController()

	const stream = await renderToReadableStream(<main>{page}</main>, {
		signal: controller.signal,
		onError: () => {},
	})

	// The abort ends the stream, and each boundary that still waits keeps its fallback.
	controller.abort()

	document.body.innerHTML = await new Response(stream).text()
}

// Each row gives the page, and the titles of its cards.
const pages: [string, ReactElement, string[]][] = [
	['SecurityPage', <SecurityPage key="page" />, ['Bans', 'Threats']],
	[
		'UserDetailsPage',
		<UserDetailsPage key="page" params={Promise.resolve({ userId: 'u1' })} />,
		['Details', 'Recent activity'],
	],
	[
		'AccountPage',
		<AccountPage key="page" searchParams={Promise.resolve({})} />,
		['Two-step sign-in', 'Connected accounts', 'Recent activity', 'Your data'],
	],
]

describe.each(pages)('%s while its data loads', (_, page, titles) => {
	it('shows each card with a second-level title in a busy region', async () => {
		await renderLoading(page)

		const headings = document.querySelectorAll('[aria-busy="true"] h2')

		expect([...headings].map((heading) => heading.textContent)).toEqual(titles)
	})
})
