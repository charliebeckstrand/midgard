import { MotionConfig, MotionConfigContext } from 'motion/react'
import { use, useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { MotionRoot } from '../../primitives/motion'
import { ReducedMotionContext } from '../../primitives/motion/context'
import { renderUI } from '../helpers'

function Mounts({ onMount }: { onMount: () => void }) {
	useEffect(onMount, [onMount])

	return null
}

function Probe({ onConfig }: { onConfig: (config: object) => void }) {
	onConfig(use(MotionConfigContext))

	return null
}

describe('MotionRoot', () => {
	it('sets reducedMotion to user for its descendants', () => {
		const onConfig = vi.fn()

		renderUI(
			<MotionRoot>
				<Probe onConfig={onConfig} />
			</MotionRoot>,
		)

		expect(onConfig).toHaveBeenLastCalledWith(expect.objectContaining({ reducedMotion: 'user' }))
	})

	// A nested root adds no second provider, so descendants read the outer
	// config object itself.
	it('reuses the config of an ancestor MotionRoot', () => {
		const outer = vi.fn()

		const inner = vi.fn()

		renderUI(
			<MotionRoot>
				<Probe onConfig={outer} />
				<MotionRoot>
					<Probe onConfig={inner} />
				</MotionRoot>
			</MotionRoot>,
		)

		expect(inner.mock.lastCall?.[0]).toBe(outer.mock.lastCall?.[0])
	})
	it('sets reducedMotion to always when the Motion setting is reduced', () => {
		const onConfig = vi.fn()

		renderUI(
			<ReducedMotionContext value={true}>
				<MotionRoot>
					<Probe onConfig={onConfig} />
				</MotionRoot>
			</ReducedMotionContext>,
		)

		expect(onConfig).toHaveBeenLastCalledWith(expect.objectContaining({ reducedMotion: 'always' }))
	})

	// The setting changes a prop of the outermost root, not the shape of the
	// tree, so React keeps each subtree mounted. The `MotionConfig` of the app
	// sets the same value as the root while the setting is not reduced.
	it('keeps its subtree mounted when the Motion setting changes', () => {
		const onMount = vi.fn()

		const tree = (reduced: boolean) => (
			<MotionConfig reducedMotion="user">
				<ReducedMotionContext value={reduced}>
					<MotionRoot>
						<MotionRoot layout>
							<Mounts onMount={onMount} />
						</MotionRoot>
					</MotionRoot>
				</ReducedMotionContext>
			</MotionConfig>
		)

		const { rerender } = renderUI(tree(false))

		rerender(tree(true))

		rerender(tree(false))

		expect(onMount).toHaveBeenCalledTimes(1)
	})
})
