import { describe, expect, it } from 'vitest'
import { makeInvoicePdf } from '../../../__benchmarks__/browser/pdf-fixtures'
import { PdfViewer } from '../../../components/pdf-viewer'
import { getSlot, present, renderUI, waitFor } from '../../helpers'
import { eachAuthorScheme } from '../helpers/forced-colors'
import { pageImage, servePdfFor } from '../helpers/pdf-viewer'
import { budget } from '../helpers/wall-clock'

/**
 * The text over the page of a PdfViewer under forced colors. Forced colors do not change the
 * page image, and they paint clear text in the text color of the palette. The runs must stay
 * clear, or each word shows two times.
 */
describe('PdfViewer text layer under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it('keeps the runs clear over the ink of the page', async () => {
			const { container } = renderUI(<PdfViewer src={servePdfFor(makeInvoicePdf(1))} />)

			await pageImage(container)

			const run = await waitFor(
				() =>
					present(
						getSlot(container, 'pdf-viewer-text-layer').querySelector('span'),
						'a run of the page',
					),
				{ timeout: budget(10_000) },
			)

			// The computed color is the author color, so the adjustment is what tells the paint.
			expect(getComputedStyle(run).forcedColorAdjust).toBe('none')

			expect(getComputedStyle(run).color).toBe('rgba(0, 0, 0, 0)')
		})
	})
})
