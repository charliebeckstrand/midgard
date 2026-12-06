import { rootProjectionNode } from 'motion'
import { frame } from '../../helpers/frames'

/** The size of the tester window, as `resize` reports it. */
function windowSize(): string {
	return `${innerWidth}x${innerHeight}`
}

/**
 * The size at the last `resize` event of the tester window, or `undefined`
 * before the first wait. One page serves each file of an instance, so the
 * value lives as long as the page.
 */
let delivered: string | undefined

addEventListener('resize', () => {
	delivered = windowSize()
})

/**
 * Waits until the browser sends the `resize` event for the current size of the
 * tester window, and until Motion lets layout animations run after it.
 *
 * Vitest sets the size of the tester iframe before each file, and a file can
 * set its own size in a `beforeAll`. Each call returns when Vitest has set the
 * size, before the browser sends `resize`. The browser sends the event in its
 * next rendering update, and a case can render before that update. A listener
 * then gets the event in the case. Motion stops each layout animation for
 * 250ms after a change of the width, so a morph that the case starts gets no
 * frames. Thus the wait also holds the case until Motion lets layout
 * animations run again.
 *
 * Motion ends the stop after 250ms, or at the next layout update of the page,
 * but a mount starts no update on a page where no layout node took a snapshot.
 * The reset of the width at the end of a file sends `resize` before the next
 * file starts, so the event has come at the first wait of that file. A case
 * that renders and presses at once then presses inside the 250ms, and its
 * layout node moves with no morph. A morph case failed on CI in this way, as
 * the first file of its page after `lightbox-corners`.
 * `motion/viewport-settle.test.tsx` holds this wait.
 *
 * The wait holds only when the page runs one file at a time
 * (`fileParallelism` in `vitest.browser.config.ts`). A file that runs beside
 * another file can change the size in a case of that file, and no wait before
 * the case can see that change.
 *
 * The read of the size lays out the page of the runner, so the iframe takes
 * its new size at once. In a rendering update, the browser sends `resize`
 * before it calls the animation frame callbacks. Thus the event has come when
 * the next frame callback runs. When the last event gave the current size, no
 * event is due, and the wait goes on to the stop of Motion.
 */
export async function settleViewport(): Promise<void> {
	const size = windowSize()

	if (size !== delivered) {
		await frame()

		delivered = size
	}

	// Motion sets the stop in its `resize` listener and clears it in a frame of
	// its loop. A page with no layout node has no root, and no stop.
	while (rootProjectionNode.current?.updateBlockedByResize) await frame()
}
