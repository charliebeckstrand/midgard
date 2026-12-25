import { expect, it } from 'vitest'
import { CodeBlock } from '../../../components/code'
import { getSlot, renderUI } from '../../helpers'
import { eachAuthorScheme, showsOnCanvas, systemColor } from '../helpers/forced-colors'

/**
 * The band of a marked line under forced colors. The palette removes the wash
 * of the band, so only the bar at its start edge shows the mark. The fine half
 * is in `geometry/code-block-lines.test.tsx`.
 */
eachAuthorScheme(() => {
	it('keeps the bar of a marked line in the highlight color', () => {
		const { container } = renderUI(<CodeBlock code="const marked = 1" markedLines={[1]} />)

		const style = getComputedStyle(getSlot(container, 'code-block-mark'))

		expect(style.borderInlineStartWidth).toBe('2px')

		expect(style.borderInlineStartColor).toBe(systemColor('Highlight'))

		expect(showsOnCanvas(style.borderInlineStartColor)).toBe(true)
	})
})
