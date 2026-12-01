import { sourceFiles } from 'ui/scripts/source/walk'
import { describe, expect, it } from 'vitest'
import { CONSUMER_ROOTS, workspaceKey } from './roots'

// Hydration-gate boundary (CONVENTIONS.md §3.10, §3.13).
//
// A value that only the browser can read waits for hydration, so the
// hydration render has the markup of the server. `useHydrated` in `ui/hooks`
// is the one home of the gate. Before, Places wrote its own gate: a
// `useSyncExternalStore` whose subscribe never fires, with a server snapshot.
//
// So no file of the apps, `auth`, or `shared` calls `useSyncExternalStore`
// with a subscribe that never fires: `noopSubscribe`, or a function that
// returns a function with an empty body. A store that changes after hydration
// has a real subscribe. `hydration-gate-boundary.test.ts` of ui holds the rule
// in ui and proves each spelling of the gate.

/** A `useSyncExternalStore` call whose subscribe is `noopSubscribe`. */
const NOOP_CALL = /useSyncExternalStore\(\s*noopSubscribe\s*,/

/** A subscribe that never fires, written in place: a function that returns an empty function. */
const EMPTY_SUBSCRIBE = /\(\)\s*=>\s*\(\)\s*=>\s*\{\s*\}/

/** Whether a source text writes its own hydration gate. */
function writesGate(code: string): boolean {
	if (!code.includes('useSyncExternalStore(')) return false

	return NOOP_CALL.test(code) || EMPTY_SUBSCRIBE.test(code)
}

describe('hydration-gate boundary', () => {
	it('gates each value of the browser on useHydrated', () => {
		const files = sourceFiles(CONSUMER_ROOTS, workspaceKey)

		expect(files.size).toBeGreaterThan(0)

		const violations = [...files].filter(([, code]) => writesGate(code)).map(([file]) => file)

		expect(
			violations,
			`files that write their own hydration gate (call \`useHydrated\` from \`ui/hooks\`):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})
