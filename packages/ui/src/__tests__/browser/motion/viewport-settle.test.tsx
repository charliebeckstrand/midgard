import { rootProjectionNode } from 'motion'
import { motion, preloadFeatures } from 'motion/react'
import { describe, expect, it, onTestFinished } from 'vitest'
import { renderUI } from '../../helpers'
import { frame, nextPaint } from '../../helpers/frames'
import { settleViewport } from '../setup/viewport'

// `motion.div` fetches the layout code of Motion on the first render that needs
// it, and the page has no root layout node before that code arrives. The load
// before the case gives the case a root in its first render.
await preloadFeatures()

/**
 * Real-browser check of `settleViewport` (`browser/setup/viewport.ts`), the
 * wait of the browser setup before each case. Motion starts no layout
 * animation for 250ms after a resize, so the wait holds until Motion takes
 * layout animations again.
 */
describe('settleViewport (real Motion)', () => {
	it('waits for the stop of a resize that came before the wait', async ({ signal }) => {
		const iframe = window.frameElement as HTMLIFrameElement

		const width = iframe.style.width

		onTestFinished(async () => {
			iframe.style.width = width

			await settleViewport()
		})

		// Motion listens for `resize` only after it mounts its first layout node.
		renderUI(<motion.div layout style={{ width: 40, height: 40 }} />)

		await nextPaint()

		signal.throwIfAborted()

		const startWidth = innerWidth

		iframe.style.width = `${startWidth + 100}px`

		// The read lays out the page of the runner, so the iframe has its width at
		// once.
		expect(innerWidth).toBe(startWidth + 100)

		// The event comes before the wait, as the reset at the end of the file
		// before gives it.
		await frame()

		expect(rootProjectionNode.current?.updateBlockedByResize).toBe(true)

		signal.throwIfAborted()

		await settleViewport()

		expect(rootProjectionNode.current?.updateBlockedByResize).toBe(false)
	})
})
