import { Check, TriangleExclamationPoint as Triangle, X } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { BreadcrumbSeparator } from '../../components/breadcrumb'
import { Icon } from '../../components/icon'
import { Glyph } from '../../primitives/glyph/glyph'
import { UIProvider } from '../../providers/ui'
import { renderUI } from '../helpers'

/** A replacement icon from another library: an `<svg>` that forwards its props. */
function Replacement({ glyph, ...props }: { glyph: string; className?: string }) {
	return <svg data-replacement={glyph} {...props} />
}

describe('UIProvider icons', () => {
	it('draws the Lucide default with no provider', () => {
		const { container } = renderUI(<Glyph icon={X} />)

		expect(container.querySelector('svg')).toHaveClass('lucide-x')
	})

	it('draws the registered icon in place of the default in a component', () => {
		const { container } = renderUI(
			<UIProvider
				icons={{ ChevronRight: <Replacement glyph="chevron" className="replacement-class" /> }}
			>
				<ol>
					<BreadcrumbSeparator />
				</ol>
			</UIProvider>,
		)

		const icon = container.querySelector('svg')

		expect(icon).toHaveAttribute('data-replacement', 'chevron')

		expect(icon).not.toHaveClass('lucide')

		// The props of `Icon` and of the call site reach the replacement, after
		// its own class.
		expect(icon).toHaveAttribute('data-slot', 'icon')

		expect(icon).toHaveAttribute('aria-hidden', 'true')

		expect(icon).toHaveClass('replacement-class', 'shrink-0', 'rtl:-scale-x-100')
	})

	it('reads the own Lucide name of an icon that ui imports under another name', () => {
		const { container } = renderUI(
			<UIProvider icons={{ TriangleExclamationPoint: <Replacement glyph="triangle" /> }}>
				<Glyph icon={Triangle} />
			</UIProvider>,
		)

		expect(container.querySelector('svg')).toHaveAttribute('data-replacement', 'triangle')
	})

	it('merges the style of a pixel size over the style of the replacement', () => {
		const { container } = renderUI(
			<UIProvider icons={{ X: <svg style={{ color: 'red', width: 1 }} /> }}>
				<Icon icon={X} size={20} />
			</UIProvider>,
		)

		expect(container.querySelector('svg')).toHaveStyle({
			color: 'rgb(255, 0, 0)',
			width: '20px',
			height: '20px',
		})
	})

	it('keeps the drawing props of Lucide off the registered icon', () => {
		const { container } = renderUI(
			<UIProvider icons={{ X: <svg data-replacement="x" /> }}>
				<Glyph
					icon={X}
					size={20}
					color="red"
					strokeWidth={2}
					absoluteStrokeWidth
					nonScalingStroke
					aria-label="Close"
				/>
			</UIProvider>,
		)

		const icon = container.querySelector('svg')

		expect(icon).toHaveAttribute('data-replacement', 'x')

		expect(icon).toHaveAttribute('aria-label', 'Close')

		for (const name of [
			'size',
			'color',
			'stroke-width',
			'absoluteStrokeWidth',
			'nonScalingStroke',
		]) {
			expect(icon).not.toHaveAttribute(name)
		}
	})

	it('hides a bare glyph from assistive technology, also a registered plain svg', () => {
		const { container } = renderUI(
			<>
				<span data-scope="default">
					<Glyph icon={X} />
				</span>
				<UIProvider icons={{ X: <svg data-replacement="x" /> }}>
					<span data-scope="registered">
						<Glyph icon={X} />
					</span>
				</UIProvider>
			</>,
		)

		for (const scope of ['default', 'registered']) {
			expect(container.querySelector(`[data-scope="${scope}"] svg`)).toHaveAttribute(
				'aria-hidden',
				'true',
			)
		}
	})

	it.each([
		['aria-label', { 'aria-label': 'Close' }],
		['aria-labelledby', { 'aria-labelledby': 'name' }],
		['role', { role: 'img' }],
	])('keeps a glyph with %s exposed', (_, props) => {
		const { container } = renderUI(
			<UIProvider icons={{ X: <svg data-replacement="x" /> }}>
				<Glyph icon={X} {...props} />
			</UIProvider>,
		)

		expect(container.querySelector('svg')).not.toHaveAttribute('aria-hidden')
	})

	it('merges the icons of a nested provider over the outer icons', () => {
		const { container } = renderUI(
			<UIProvider
				icons={{ X: <Replacement glyph="outer-x" />, Check: <Replacement glyph="outer-check" /> }}
			>
				<span data-scope="outer">
					<Glyph icon={Check} />
				</span>
				<UIProvider icons={{ Check: <Replacement glyph="inner-check" /> }}>
					<span data-scope="inner">
						<Glyph icon={X} />
						<Glyph icon={Check} />
					</span>
				</UIProvider>
			</UIProvider>,
		)

		const drawn = (scope: string) =>
			[...container.querySelectorAll(`[data-scope="${scope}"] svg`)].map((svg) =>
				svg.getAttribute('data-replacement'),
			)

		expect(drawn('outer')).toEqual(['outer-check'])

		expect(drawn('inner')).toEqual(['outer-x', 'inner-check'])
	})

	it('keeps the per-instance icon over the registered icon', () => {
		const { container } = renderUI(
			<UIProvider icons={{ ChevronRight: <Replacement glyph="chevron" /> }}>
				<ol>
					<BreadcrumbSeparator>/</BreadcrumbSeparator>
				</ol>
			</UIProvider>,
		)

		expect(container.querySelector('svg')).toBeNull()

		expect(container.querySelector('[data-slot="breadcrumb-separator"]')).toHaveTextContent('/')
	})
})
