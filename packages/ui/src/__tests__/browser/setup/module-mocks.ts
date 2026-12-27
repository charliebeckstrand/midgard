import { vi } from 'vitest'
// The mock modules load before the other imports. Each one waits on its real
// module (`vi.importActual`). A factory that loads a mock later waits behind
// the module requests of the files, sometimes for seconds. Its request then
// stays open while thousands of other requests pass, and Playwright disposes
// it ("route.fulfill: The object has been collected"). Loaded here, the
// factory gets the mock from the module cache.
import '../../mocks/floating-ui'
import '../../mocks/motion-clock'
import '../../mocks/motion-react'
import '../../mocks/motion-react-m'

/**
 * Browser-suite module mocks. `@floating-ui/react` is mocked: overlay panels
 * render inline and settled (the real autoUpdate/ref-callback cycle loops under
 * a headless, act-less render, causing "Maximum update depth exceeded"), and the
 * contrast check needs the panel's colors, not its position. `motion/react` and
 * `motion/react-m` are mocked; a half-played fade must not present a transient
 * opacity to `color-contrast`. The clock of an overlay panel is mocked for the
 * same reason.
 */
vi.mock('@floating-ui/react', async () => (await import('../../mocks/floating-ui')).default)
vi.mock('motion/react', async () => (await import('../../mocks/motion-react')).default)
vi.mock('motion/react-m', async () => (await import('../../mocks/motion-react-m')).default)
vi.mock(
	'../../../utilities/motion-clock',
	async () => (await import('../../mocks/motion-clock')).default,
)
