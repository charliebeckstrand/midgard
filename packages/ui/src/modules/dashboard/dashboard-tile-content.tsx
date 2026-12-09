'use client'

import type { ReactNode } from 'react'
import { Suspense, useRef } from 'react'
import { dataAttr } from '../../core/data-attr'
import { ContentHeightProvider } from '../../primitives/content/context'
import type { Mount } from '../../primitives/mount'
import { MountHold } from '../../primitives/mount'
import { useMountViewportHold } from '../../primitives/mount/use-mount-viewport-hold'
import { k } from '../../recipes/kata/dashboard'
import { DashboardTileContext } from './context'
import type { DashboardTileBoundaryProps } from './dashboard-tile-boundary'
import { DashboardTileBoundary } from './dashboard-tile-boundary'

/** Props for {@link DashboardTileContent}. @internal */
export type DashboardTileContentProps = {
	/** The id of the tile, which the scope hooks read. */
	id: string
	/** The mount policy of the content. */
	mount: Mount
	/** Whether the content is inert, as in edit mode. */
	inert: boolean
	/** What the tile shows while the content suspends or is held back. */
	fallback: ReactNode
	/**
	 * Whether the box can take the height of its content, so a widget can claim
	 * it. It is `false` where the box keeps its size, as in the expand dialog.
	 * A held box keeps its size too, because the hold cannot know the height of
	 * the content.
	 */
	contentHeight: boolean
	/** The widget. */
	children?: ReactNode
} & Pick<DashboardTileBoundaryProps, 'label' | 'onError'>

/**
 * The content box of a tile: the scope of the tile, its error boundary, and its
 * Suspense boundary, behind the mount policy. Under `always`, the content renders
 * at once, and no observer runs.
 *
 * @internal
 */
export function DashboardTileContent({
	id,
	label,
	mount,
	inert,
	fallback,
	onError,
	contentHeight,
	children,
}: DashboardTileContentProps) {
	const body = (
		<DashboardTileContext value={id}>
			<ContentHeightProvider value={contentHeight && mount === 'always'}>
				<DashboardTileBoundary label={label} onError={onError}>
					<Suspense fallback={fallback}>{children}</Suspense>
				</DashboardTileBoundary>
			</ContentHeightProvider>
		</DashboardTileContext>
	)

	if (mount === 'always') {
		return (
			<div data-slot="dashboard-tile-content" inert={inert} className={k().content}>
				{body}
			</div>
		)
	}

	return (
		<HeldDashboardTileContent mount={mount} inert={inert} fallback={fallback}>
			{body}
		</HeldDashboardTileContent>
	)
}

/** Props for {@link HeldDashboardTileContent}. @internal */
type HeldDashboardTileContentProps = {
	/** The policy that holds the content: `lazy` or `active`. */
	mount: Exclude<Mount, 'always'>
	/** Whether the content is inert. */
	inert: boolean
	/** What the tile shows while the content is held back. */
	fallback: ReactNode
	/** The scoped, guarded content. */
	children: ReactNode
}

/**
 * The content box behind the viewport gate (`useMountViewportHold`). The cell holds
 * the space, so nothing shifts when the content comes.
 *
 * @internal
 */
function HeldDashboardTileContent({
	mount,
	inert,
	fallback,
	children,
}: HeldDashboardTileContentProps) {
	const ref = useRef<HTMLDivElement>(null)

	const { hold } = useMountViewportHold(ref, mount)

	return (
		<div
			ref={ref}
			data-slot="dashboard-tile-content"
			data-deferred={dataAttr(!hold.present)}
			inert={inert}
			className={k().content}
		>
			{hold.present ? <MountHold hold={hold}>{children}</MountHold> : fallback}
		</div>
	)
}
