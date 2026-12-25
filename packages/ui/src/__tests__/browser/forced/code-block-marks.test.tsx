import { expect, it } from 'vitest'
import { CodeBlock, primeCodeBlock } from '../../../components/code'
import { getSlot, renderUI } from '../../helpers'
import { eachAuthorScheme, showsOnCanvas, systemColor } from '../helpers/forced-colors'

/**
 * The band of a marked line under forced colors. The palette removes the wash
 * of the band, so only the bar at its start edge shows the mark. The fine half
 * is in `geometry/code-block-lines.test.tsx`.
 */
eachAuthorScheme(() => {
	it.each([
		['github-dark-default', '#0d1117', 'dark'],
		['github-light-default', '#ffffff', 'light'],
	] as const)('keeps the bar of a marked line in the highlight color (%s)', (theme, bg, type) => {
		const code = 'const marked = 1'

		primeCodeBlock({ code, theme, bg, type, html: `<pre class="shiki"><code>${code}</code></pre>` })

		const { container } = renderUI(<CodeBlock code={code} theme={theme} markedLines={[1]} />)

		expect(container.querySelector('[data-canvas]')).toHaveAttribute('data-canvas', type)

		const style = getComputedStyle(getSlot(container, 'code-block-mark'))

		expect(style.borderInlineStartWidth).toBe('2px')

		expect(style.borderInlineStartColor).toBe(systemColor('Highlight'))

		expect(showsOnCanvas(style.borderInlineStartColor)).toBe(true)
	})
})
