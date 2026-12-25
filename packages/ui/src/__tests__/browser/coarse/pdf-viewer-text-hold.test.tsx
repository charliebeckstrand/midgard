import { expect, it } from 'vitest'
import { makeInvoicePdf } from '../../../__benchmarks__/browser/pdf-fixtures'
import { PdfViewer } from '../../../components/pdf-viewer'
import { getSlot, present, renderUI, waitFor } from '../../helpers'
import { pageImage, servePdfFor } from '../helpers/pdf-viewer'
import { budget } from '../helpers/wall-clock'

/**
 * A hold on a touch screen opens the lens while the magnifier is on, so the text under the
 * finger must not start a selection too. While the magnifier is off, the hold selects text.
 */
it.each([
	{ magnifier: true, select: 'none' },
	{ magnifier: false, select: 'text' },
])('gives the text of the page user-select $select', async ({ magnifier, select }) => {
	const { container } = renderUI(
		<div style={{ width: '360px', height: '600px' }}>
			<PdfViewer src={servePdfFor(makeInvoicePdf(1))} magnifier={magnifier} />
		</div>,
	)

	await pageImage(container)

	const run = await waitFor(
		() => present(getSlot(container, 'pdf-viewer-text-layer').querySelector('span'), 'a run'),
		{ timeout: budget(10_000) },
	)

	expect(getComputedStyle(run).userSelect).toBe(select)
})
