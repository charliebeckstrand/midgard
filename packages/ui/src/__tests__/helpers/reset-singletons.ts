import { afterEach } from 'vitest'
import { __resetAnnouncer } from '../../core/announcer'
import { __resetOverlayFingerLift } from '../../primitives/overlay/use-overlay-absorb'
import { __resetAbandonedTouches } from '../../utilities/abandoned-touch'
import { __resetPress } from '../../utilities/after-press'
import { __resetTextSelectionHold } from '../../utilities/hold-text-selection'
import { __resetLastInput } from '../../utilities/last-input'

/**
 * Returns the package's module-scope state to its unused shape between tests.
 *
 * The `unit`, `docs`, `pure`, `boundary`, and `geometry` projects and each browser
 * instance run `isolate: false`, so one module registry serves every file a worker or a page
 * runs. A module that holds state outside a component therefore carries it
 * across files, and the file that suffers is not the file that set it.
 *
 * This is the one place a reset is registered, so both setups call one function
 * and a new seam reaches every suite at once. Each reset also takes the hook it
 * needs here, because they need different ones.
 *
 * It is deliberately short. More modules hold module-scope state, and each
 * needs a measurement before it gains a seam. A proposed seam for the
 * media-query registries turned out to guard nothing: a registry drops itself
 * when its last subscriber unsubscribes, and cleanup unmounts every subscriber.
 * The resets below are the ones with a mechanism rather than a suspicion. The
 * counter in `use-scroll-lock` and the holds in `use-drag-cursor` balance on unmount,
 * the `document-listener` registries and the time-ago ticker drop themselves
 * like the media-query ones, and the PDF viewer's `sharedWorker` clears itself
 * when its worker fails. Measure one before adding it here.
 */
export function installSingletonResets(): void {
	// The live regions sit on document.body, outside React's tree, so cleanup
	// does not remove them. An `afterEach`, because the residue guard reads the
	// body once every `afterEach` has run.
	afterEach(__resetAnnouncer)

	// A case that presses a touch and never lifts it, or lifts it and ends before
	// the release delay, leaves `select-none` on `<html>` and the touch in the
	// held set. The next file then starts inside that hold, and its own release
	// never comes. An `afterEach`, for the same reason as the announcer.
	afterEach(__resetTextSelectionHold)

	// The overlay records the last lift of a finger on the page. A case that
	// taps leaves its lift, and an overlay that the next case opens in the
	// double-tap window can read it as the tap that opened it.
	afterEach(__resetOverlayFingerLift)

	// The page records its last input. A case that taps leaves a touch. An
	// overlay that the next case opens then focuses its root and not its first
	// field, and a tooltip of the next case does not open on focus.
	afterEach(__resetLastInput)

	// The page records each touch pointer that is down. A case that presses a
	// touch and never lifts it leaves the pointer, and the next touchend of a
	// later case cancels it.
	afterEach(__resetAbandonedTouches)

	// The page records the press that is down. A case that presses a mouse button
	// and never releases it leaves the press, and the message of a blur in a later
	// case then waits for its end.
	afterEach(__resetPress)

	// The PDF document cache holds each document that a case loads. A reset in
	// the body of a case does not empty it: the unmount in `cleanup` withdraws the
	// rail of the viewer, and that withdrawal adds an empty entry for the source
	// again. The next file then reads that entry as its own. An `afterEach`, so
	// that the reset runs after `cleanup`.
	//
	// The hook imports the cache when it runs. A static import here loads the
	// cache, and the `utilities` barrel that it imports, before the test file. A
	// `vi.mock` of a module in that graph then cannot replace it, as in
	// `runtime-hydration.test.tsx`.
	afterEach(async () => {
		const { resetDocumentCache } = await import(
			'../../components/pdf-viewer/pdf-viewer-document-cache'
		)

		resetDocumentCache()
	})

	// A page loads the editor of a Wysiwyg one time. A case that loads it leaves
	// it loaded, so the field of a later file shows the editor at once and not
	// its source. The hook imports the module when it runs, for the reason
	// above.
	afterEach(async () => {
		const { __resetWysiwygEngine } = await import('../../modules/wysiwyg/use-wysiwyg-editor')

		__resetWysiwygEngine()
	})
}
