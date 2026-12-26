import { act, screen } from '@testing-library/react'
import { Outlet } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { FakeClock } from '../../__tests__/helpers/fake-clock'
import { it as clockIt } from '../../__tests__/helpers/fake-clock'
import { FIRST_WRITE_DELAY_MS } from '../../core/announcer.ts'
import { PageTabs } from '../kit/page-tabs.tsx'
import { renderShell } from './helpers/render-shell.tsx'

// The provider of the search loads the palette 1 s after its mount. This import
// loads it at collection, so a slow case does not wait for it
// (`preload-boundary.test.ts`).
import '../search/ui/search-palette.tsx'

// Each tab of a page has its own address, so each tab has its own title
// (WCAG 2.4.2). A move to a new page announces the title of the new page,
// because the focus stays on the link in the sidebar.

function Progress() {
	return (
		<PageTabs tabs={['Bar', 'Gauge']}>
			<p>Bar tab</p>
		</PageTabs>
	)
}

function renderProgress(path: string) {
	return renderShell(path, {
		children: [
			{
				id: '/progress',
				path: 'progress',
				Component: Progress,
				children: [{ path: 'gauge', Component: () => <p>Gauge tab</p> }],
			},
			{ id: '/button', path: 'button', Component: () => <p>Button page</p> },
			{ path: '*', Component: Outlet },
		],
	})
}

/** The text of the polite live region, after its first write lands. */
async function politeText(clock: FakeClock): Promise<string | undefined> {
	await clock.nextFrame()

	await clock.advance(FIRST_WRITE_DELAY_MS)

	return politeRegion()?.textContent ?? undefined
}

function politeRegion(): Element | null {
	return document.querySelector('[data-slot="live-region"][aria-live="polite"]')
}

describe('docs page title', () => {
	it('puts the name of the tab before the name of the page', () => {
		renderProgress('/progress/gauge')

		expect(screen.getByText('Gauge tab')).toBeTruthy()

		expect(document.title).toBe('Gauge · Progress · Docs')
	})

	it('names the first tab at the path of the page', () => {
		renderProgress('/progress')

		expect(document.title).toBe('Bar · Progress · Docs')
	})
})

describe('docs page announcement', () => {
	clockIt(
		'announces the title of a new page, and not the first page or a new tab',
		async ({ clock, signal }) => {
			const router = renderProgress('/button')

			expect(await politeText(clock)).toBeFalsy()

			await act(() => router.navigate('/progress'))

			expect(await politeText(clock)).toBe('Progress')

			signal.throwIfAborted()

			const region = politeRegion()

			if (region) region.textContent = ''

			await act(() => router.navigate('/progress/gauge'))

			expect(await politeText(clock)).toBeFalsy()
		},
	)
})
