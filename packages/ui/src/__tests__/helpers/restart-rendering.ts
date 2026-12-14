/** The parts of the jsdom rendering scheduler that the restart uses. */
type RenderingScheduler = {
	requestFrame(document: DocumentImpl): void
	requestStyleUpdate(): void
}

/** The parts of the jsdom document implementation that the restart uses. */
type DocumentImpl = {
	_defaultView: RenderingWindow
	_getInclusiveDescendantDocuments(): DocumentImpl[]
}

/** The jsdom window, with its rendering scheduler and its document. */
type RenderingWindow = {
	_renderingScheduler: RenderingScheduler
	_document: DocumentImpl
}

/**
 * Gives the jsdom window a new rendering scheduler on the real clock. The
 * shared `afterEach` calls it after it removes a fake clock.
 *
 * @remarks
 * jsdom runs each frame and each style update from one `setTimeout`, and it
 * keeps the handle until the timer runs. It reads the global `setTimeout` when
 * it schedules, so under a fake clock the timer goes on the fake clock.
 * `useRealTimers` removes that timer, but the scheduler keeps the handle, and
 * it starts no new timer while it has one. Thus no frame or style update runs
 * again on the shared window (`isolate: false`), and each later test that waits
 * for a frame times out.
 *
 * The scheduler holds the handle in a private field, so the restart replaces
 * the scheduler of each window in the tree. The new scheduler then requests one
 * frame and one style update, because the old one can have work that it did not
 * run: a frame callback, a focus fixup, or a change of a media query.
 */
export function restartRendering(): void {
	const root = (window as unknown as RenderingWindow)._document

	const Scheduler = root._defaultView._renderingScheduler.constructor as new (
		root: DocumentImpl,
	) => RenderingScheduler

	const scheduler = new Scheduler(root)

	for (const frameDocument of root._getInclusiveDescendantDocuments()) {
		frameDocument._defaultView._renderingScheduler = scheduler
	}

	scheduler.requestFrame(root)

	scheduler.requestStyleUpdate()
}
