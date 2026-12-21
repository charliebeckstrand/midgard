import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { Dialog, DialogBody, DialogPanel } from '../../../components/dialog'
import { frames, getSlot, renderUI } from '../../helpers'

/**
 * The body of a panel shows a scrollbar only when its content overflows. The
 * scroll region of a panel (`narabi.fit.scroll`) is `overflow-y-auto`. With
 * `overflow-y-scroll`, a classic scrollbar takes 15 px of the width of each
 * body, also when the content fits.
 *
 * The case runs with real scrollbars (the `scrollbars` instance of
 * `vitest.browser.config.ts`), because a hidden scrollbar takes no width.
 */
describe('panel body scrollbar (real browser, real scrollbars)', () => {
	/** Renders a dialog with `content` in its body. `gutter` reads the width that the scrollbar of the body takes. */
	function renderBody(content: ReactNode) {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel aria-label="Edit visit">
					<DialogBody>{content}</DialogBody>
				</DialogPanel>
			</Dialog>,
		)

		const body = getSlot(document.body, 'dialog-body')

		return { body, gutter: () => body.offsetWidth - body.clientWidth }
	}

	it('shows no scrollbar when the content fits', async () => {
		const { body, gutter } = renderBody(<p>Short content</p>)

		await frames()

		expect(body.scrollHeight).toBeLessThanOrEqual(body.clientHeight)

		expect(gutter()).toBe(0)
	})

	it('shows a scrollbar when the content overflows', async () => {
		// The control case: it proves that the instance has scrollbars that take width.
		const { body, gutter } = renderBody(<div style={{ height: 4000 }} />)

		await frames()

		expect(body.scrollHeight).toBeGreaterThan(body.clientHeight)

		expect(gutter()).toBeGreaterThan(0)
	})
})
