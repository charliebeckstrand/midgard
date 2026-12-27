import type { ReactNode } from 'react'
import * as m from '../../../primitives/motion/motion-elements'
import { ugoki } from '../../../recipes/kiso'

/** A panel that fades out, for a bare `Overlay`. An overlay stays for the exit of its content, and has none of its own. */
export function ExitPanel({ children }: { children: ReactNode }) {
	return <m.div {...ugoki.overlay}>{children}</m.div>
}
