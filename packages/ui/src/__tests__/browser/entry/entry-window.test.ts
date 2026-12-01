import { afterEach, describe, expect, it } from 'vitest'
import { frames } from '../../helpers/frames'

/**
 * Spike S21 of the server render plan. It proves the method of M5 in each
 * engine: a mark enters with `@starting-style` only while its chart holds the
 * entry window open. The chart of the server markup does not open the window,
 * so its marks rest. The test reads the CSS transitions through
 * `getAnimations()`, which also flushes the style, so it needs no timer.
 */
const STYLE = `
.mark { inline-size: 100px; block-size: 20px; background: blue; }
@media (prefers-reduced-motion: no-preference) {
	:not(:where(.reduced-motion, .reduced-motion *)) > .mark {
		transition: opacity 400ms linear(0, 0.6 30%, 1.05 60%, 1);
		transition-delay: calc(var(--i, 0) * 100ms);
	}
	@starting-style {
		[data-entering]:not(:where(.reduced-motion, .reduced-motion *)) > .mark { opacity: 0; }
	}
}
`

let style: HTMLStyleElement | null = null

/** Adds the stylesheet of the probe. */
function addStyle() {
	style = document.createElement('style')

	style.textContent = STYLE

	document.head.append(style)
}

/** A chart root with two marks. `entering` opens the entry window. */
function makeChart(entering: boolean): HTMLDivElement {
	const root = document.createElement('div')

	if (entering) root.setAttribute('data-entering', '')

	root.innerHTML = '<div class="mark" style="--i:0"></div><div class="mark" style="--i:1"></div>'

	return root
}

/** The opacity transitions that run on the marks of `root`. */
function entries(root: HTMLElement): CSSTransition[] {
	return [...root.children].flatMap((mark) =>
		mark
			.getAnimations()
			.filter((animation): animation is CSSTransition => animation instanceof CSSTransition)
			.filter((transition) => transition.transitionProperty === 'opacity'),
	)
}

afterEach(() => {
	style?.remove()

	style = null

	document.documentElement.classList.remove('reduced-motion')
})

describe('S21 entry window', () => {
	it('supports @starting-style and linear() easing', () => {
		expect(CSS.supports('transition-timing-function', 'linear(0, 1)')).toBe(true)

		expect('CSSStartingStyleRule' in window).toBe(true)
	})

	it('rests a mark of the server markup when the style arrives', async () => {
		// The markup is in the page before the stylesheet, as server HTML is.
		const chart = makeChart(false)

		document.body.append(chart)

		addStyle()

		await frames()

		expect(entries(chart)).toEqual([])

		chart.remove()
	})

	it('enters a mark that mounts inside an open window, with the stagger', async () => {
		addStyle()

		const chart = makeChart(true)

		document.body.append(chart)

		const found = entries(chart)

		expect(found).toHaveLength(2)

		expect(found.map((transition) => transition.effect?.getTiming().delay)).toEqual([0, 100])

		chart.remove()
	})

	it('keeps the entry when the window closes, and does not enter again after display none', async () => {
		addStyle()

		const chart = makeChart(true)

		document.body.append(chart)

		expect(entries(chart)).toHaveLength(2)

		chart.removeAttribute('data-entering')

		await frames()

		expect(entries(chart).every((transition) => transition.playState === 'running')).toBe(true)

		for (const transition of entries(chart)) transition.finish()

		chart.style.display = 'none'

		expect(entries(chart)).toEqual([])

		chart.style.display = ''

		expect(entries(chart)).toEqual([])

		chart.remove()
	})

	it('enters again after display none while the window is open', async () => {
		addStyle()

		const chart = makeChart(true)

		document.body.append(chart)

		for (const transition of entries(chart)) transition.finish()

		chart.style.display = 'none'

		expect(entries(chart)).toEqual([])

		chart.style.display = ''

		expect(entries(chart)).toHaveLength(2)

		chart.remove()
	})

	it('does not enter under the reduced-motion root class', () => {
		addStyle()

		document.documentElement.classList.add('reduced-motion')

		const chart = makeChart(true)

		document.body.append(chart)

		expect(entries(chart)).toEqual([])

		chart.remove()
	})
})
