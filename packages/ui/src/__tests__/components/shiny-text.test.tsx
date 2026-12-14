import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ShinyText, ShinyTextSkeleton } from '../../components/shiny-text'
import { bySlot, getSlot, renderUI } from '../helpers'
import { installControlledObserver } from '../helpers/controlled-intersection'

// A CSS animation runs the sweep. The class carries it behind `motion-safe:`,
// so the gate here is whether the class is on the span.
const SWEEP = 'motion-safe:animate-shiny-text'

describe('ShinyText', () => {
	it('renders its children inside the masked span', () => {
		const { container } = renderUI(<ShinyText>Shine</ShinyText>)

		expect(bySlot(container, 'shiny-text')).toHaveTextContent('Shine')
	})

	it('masks the text with the gradient highlight', () => {
		const { container } = renderUI(<ShinyText shineColor="red">Shine</ShinyText>)

		const el = bySlot(container, 'shiny-text')

		expect(el).toHaveClass('bg-clip-text', 'text-transparent')

		expect(el?.style.backgroundImage).toContain('red')
	})

	it('merges a consumer style rather than losing the gradient to it', () => {
		const { container } = renderUI(
			<ShinyText shineColor="red" style={{ marginInlineStart: 4 }}>
				Shine
			</ShinyText>,
		)

		const el = bySlot(container, 'shiny-text')

		// The consumer's own key lands.
		expect(el?.style.marginInlineStart).toBe('4px')

		// The keys that carry the sweep survive it.
		expect(el?.style.backgroundImage).toContain('red')

		// jsdom normalizes `200% auto` to `200%`.
		expect(el?.style.backgroundSize).toContain('200%')
	})

	it('keeps a consumer play state while the text is in view', () => {
		const { container } = renderUI(
			<ShinyText style={{ animationPlayState: 'paused' }}>Shine</ShinyText>,
		)

		expect(bySlot(container, 'shiny-text')?.style.animationPlayState).toBe('paused')
	})

	// The gradient is twice the width of the text, so a position of p% puts the
	// shine at (1 - p/100) of the text width. At rest the shine is past the edge
	// where the sweep starts. jsdom applies no class, so the cases read the
	// classes; the browser suite reads the sweep that they run.
	it('parks the shine past the right edge and sweeps it to the inline start by default', () => {
		const observer = installControlledObserver()

		const { container } = renderUI(<ShinyText>Shine</ShinyText>)

		observer.report(true)

		const el = bySlot(container, 'shiny-text')

		expect(el).toHaveClass(
			'[background-position:-50%_center]',
			'rtl:[background-position:150%_center]',
			SWEEP,
			'rtl:motion-safe:animate-shiny-text-reverse',
		)
	})

	it('parks the shine past the left edge and sweeps it to the inline end with direction end', () => {
		const observer = installControlledObserver()

		const { container } = renderUI(<ShinyText direction="end">Shine</ShinyText>)

		observer.report(true)

		const el = bySlot(container, 'shiny-text')

		expect(el).toHaveClass(
			'[background-position:150%_center]',
			'rtl:[background-position:-50%_center]',
			'motion-safe:animate-shiny-text-reverse',
			'rtl:motion-safe:animate-shiny-text',
		)

		expect(el).not.toHaveClass(SWEEP)
	})

	it('takes the time of a sweep from duration', () => {
		const { container } = renderUI(<ShinyText duration={3000}>Shine</ShinyText>)

		expect(bySlot(container, 'shiny-text')?.style.animationDuration).toBe('3000ms')
	})

	it('sweeps in the server markup, before an observer reports', () => {
		const html = renderToString(<ShinyText>Shine</ShinyText>)

		expect(html).toContain(SWEEP)

		expect(html).not.toContain('animation-play-state')
	})

	it('pauses the sweep off screen and runs it again in view', () => {
		const observer = installControlledObserver()

		const { container } = renderUI(<ShinyText>Shine</ShinyText>)

		const el = bySlot(container, 'shiny-text')

		expect(el).toHaveClass(SWEEP)

		expect(el?.style.animationPlayState).toBe('')

		observer.report(false)

		expect(el).toHaveClass(SWEEP)

		expect(el?.style.animationPlayState).toBe('paused')

		observer.report(true)

		expect(el?.style.animationPlayState).toBe('')
	})

	it('renders static text and runs no sweep when animate is false', () => {
		const { container } = renderUI(<ShinyText animate={false}>Shine</ShinyText>)

		expect(bySlot(container, 'shiny-text')).toHaveTextContent('Shine')

		expect(bySlot(container, 'shiny-text')).not.toHaveClass(SWEEP)
	})

	it('watches the viewport only while the sweep runs', () => {
		const observer = installControlledObserver()

		const { rerender } = renderUI(<ShinyText animate={false}>Shine</ShinyText>)

		expect(observer.observed()).toBe(0)

		rerender(<ShinyText>Shine</ShinyText>)

		expect(observer.observed()).toBe(1)
	})
})

describe('ShinyTextSkeleton', () => {
	it('renders an inline span with a width, so it is valid in a paragraph and does not collapse', () => {
		const { container } = renderUI(
			<p>
				Status: <ShinyTextSkeleton />
			</p>,
		)

		const el = getSlot(container, 'placeholder')

		expect(el.tagName).toBe('SPAN')

		expect(el.parentElement?.tagName).toBe('P')

		expect(el).toHaveClass('inline-block', 'w-full')
	})
})
