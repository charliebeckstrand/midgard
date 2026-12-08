'use client'

import type { ReactNode, Ref } from 'react'
import type { BreakpointFrameContextValue } from '../breakpoint/context'
import { BreakpointFrameContext } from '../breakpoint/context'
import { useDensityScope } from '../density/context'
import { useDirectionScope } from '../direction/context'

/** Props for {@link PortalHost}. @internal */
type PortalHostProps = {
	/**
	 * The breakpoint frame of the node that the portal renders into, from
	 * `findBreakpointFrame`. `null` gives the viewport.
	 */
	frame: BreakpointFrameContextValue | null
	/** The host element. */
	ref?: Ref<HTMLDivElement>
	/** The surface in the portal. */
	children: ReactNode
}

/**
 * The host of a surface that a portal takes out of the DOM subtree of the
 * place that opened it. `Portal` and the toast viewport render their surface
 * in this host.
 *
 * @remarks
 * The attributes that cascade through the DOM do not reach a surface in a
 * portal. Thus the host writes the step of the nearest density scope as
 * `data-density` and the direction of the nearest direction scope as `dir`.
 * Outside a scope it writes nothing, and the surface follows the root
 * element. The host is `data-slot="portal"` with `display: contents`, so it
 * makes no box and changes no layout or positioning.
 *
 * The host also gives `frame` to the breakpoint reads of the surface, so a
 * responsive value in the surface reads the box that holds the portal, as its
 * CSS does.
 *
 * @internal
 */
export function PortalHost({ frame, ref, children }: PortalHostProps) {
	const density = useDensityScope()

	const dir = useDirectionScope()

	return (
		<div
			ref={ref}
			data-slot="portal"
			data-density={density ?? undefined}
			dir={dir ?? undefined}
			className="contents"
		>
			<BreakpointFrameContext value={frame}>{children}</BreakpointFrameContext>
		</div>
	)
}
