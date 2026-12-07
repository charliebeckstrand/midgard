import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { Card, CardDescription } from '../../components/card'
import { Text } from '../../components/text'
import { iro } from '../../recipes/kiso/iro'
import { renderUI, screen } from '../helpers'
import { classNames } from '../helpers/class-stops'
import { holdRootClass } from './helpers/root-state'

/**
 * The ink of muted text inside a glass parent (real paint). A glass surface has
 * a clear fill, so muted prose there takes the default ink (`iro.on.glass`),
 * the ink that comes nearest to a fixed ratio over busy content. A muted rung
 * that marks a state keeps its own ink, so the state still shows. The parent
 * carries the glass marker that each glass surface sets: the `group/glass`
 * class and `data-glass`.
 */

/** Renders `children` inside a glass parent when `glass` is true. */
function renderIn(glass: boolean, children: ReactNode) {
	renderUI(
		glass ? (
			<div className="group/glass" data-glass="">
				{children}
			</div>
		) : (
			<div>{children}</div>
		),
	)
}

/** The computed color of the element with the text `text`. */
function readInk(text: string): string {
	return getComputedStyle(screen.getByText(text)).color
}

const prose = {
	'Text with the muted tone': <Text tone="muted">Prose</Text>,
	'a Card description': (
		<Card>
			<CardDescription>Prose</CardDescription>
		</Card>
	),
} as const

const names = Object.keys(prose) as (keyof typeof prose)[]

describe('muted ink inside a glass parent (real browser)', () => {
	describe.each(['light', 'dark'] as const)('in %s', (mode) => {
		it.each(names)('paints %s with the default ink on glass', (name) => {
			if (mode === 'dark') holdRootClass('dark')

			renderIn(
				true,
				<>
					{prose[name]}
					<Text>Default</Text>
				</>,
			)

			expect(readInk('Prose')).toBe(readInk('Default'))
		})

		it.each(names)('keeps the muted ink of %s off glass', (name) => {
			if (mode === 'dark') holdRootClass('dark')

			renderIn(
				false,
				<>
					{prose[name]}
					<Text>Default</Text>
				</>,
			)

			expect(readInk('Prose')).not.toBe(readInk('Default'))
		})

		it('keeps the muted rung of a state on glass', () => {
			if (mode === 'dark') holdRootClass('dark')

			renderIn(
				true,
				<>
					<span className={classNames([iro.text.muted]).join(' ')}>State</span>
					<Text>Default</Text>
				</>,
			)

			expect(readInk('State')).not.toBe(readInk('Default'))
		})
	})
})
