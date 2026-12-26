import { vi } from 'vitest'

/**
 * Module mocks applied to every test file.
 *
 * These must be global. The unit project runs `isolate: false`, so one module
 * registry serves every file a worker runs: a per-file `vi.mock` of the same
 * module reaches the files scheduled after it, and `sequence.shuffle` decides
 * which those are. No file in that project declares one, and none can:
 * `test-isolation-boundary.test.ts` enforces it. A suite that needs a different
 * double drives the global mock instead, with a spy or through a stub the mock
 * already reads (see `components/use-hold-button-gesture`, which drives the
 * `animate` spy and stubs `matchMedia` for reduced motion).
 *
 * The `integration` project keeps `forks`, so the suites that genuinely need a
 * per-file `vi.mock` live there.
 */

vi.mock('@floating-ui/react', async () => (await import('../mocks/floating-ui')).default)

vi.mock('motion', async () => (await import('../mocks/motion')).default)

vi.mock('motion/react', async () => (await import('../mocks/motion-react')).default)

vi.mock('motion/react-m', async () => (await import('../mocks/motion-react-m')).default)

// jsdom paints no frame, and the motion doubles above are instant, so there is no
// frame to wait for. A render in a frame callback could also land in an `act` of
// another update. The browser suite runs the real hook.
vi.mock('../../hooks/use-painted', () => ({ usePainted: (value: boolean) => value }))

// The thread boundary of `CodeBlock`: jsdom has no `Worker`, so a fake worker
// answers in its place.
vi.mock(
	'../../components/code/code-shiki-port',
	async () => (await import('../mocks/shiki')).default,
)

// Vitest sets no `browser` condition, so the `#code-highlight` import of
// `CodeBlock` resolves to the highlighter of the server, which runs Shiki on
// the thread of the render. jsdom stands in for a browser, so the import takes
// the client of the worker, as a browser build does, and the fake worker above
// answers it.
vi.mock('#code-highlight', async () => await import('../../components/code/code-shiki'))

// The OSRM client of the map: no test reaches the network, so a fixed route
// answers in its place (`helpers/fetch-guard.ts`).
vi.mock(
	'../../modules/map/engine/map-routing/osrm',
	async () => (await import('../mocks/map-routing')).default,
)
