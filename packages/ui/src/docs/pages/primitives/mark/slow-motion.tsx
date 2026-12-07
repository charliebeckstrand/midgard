import type { ReactNode } from 'react'
import { MarkSpeedContext } from '../../../../primitives/mark/context.ts'

/**
 * Plays each mark motion inside it at a quarter of its speed while `on` is
 * set, so that a reader can see a travel slowly. Only the docs use it.
 */
export function SlowMotion({ on, children }: { on: boolean; children: ReactNode }) {
	return <MarkSpeedContext value={on ? 0.25 : 1}>{children}</MarkSpeedContext>
}
