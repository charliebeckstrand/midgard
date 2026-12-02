'use client'

import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { IconButton } from '../../components/icon-button'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/tooltip'
import { useHasHover } from '../../hooks/use-has-hover'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/dashboard'
import { dashboardMessages } from './dashboard-messages'
import { DashboardTileGuard } from './dashboard-tile-boundary'

/** Props for {@link DashboardTileHint}. @internal */
export type DashboardTileHintProps = {
	/** The name of the tile, for the name of the button and the guard of the hint. */
	label: string
	/** The text of the tooltip. */
	hint: ReactNode
	/** Receives each error that the guard of the hint catches. */
	onError: (error: unknown) => void
	/** Fires when the tooltip of the hint opens or closes. */
	onOpenChange?: (open: boolean) => void
}

/**
 * The info button after the title of a tile, and the tooltip that shows the
 * hint of the tile. A hover opens the tooltip on a device with a mouse. A touch
 * screen has no hover, so there a tap opens it. A keyboard focus opens it on
 * each device.
 *
 * @internal
 */
export function DashboardTileHint({ label, hint, onError, onOpenChange }: DashboardTileHintProps) {
	const intl = useIntl()

	const trigger = useHasHover() ? 'hover' : 'click'

	return (
		<Tooltip trigger={trigger} onOpenChange={onOpenChange}>
			<TooltipTrigger>
				<IconButton
					data-slot="dashboard-tile-hint"
					aria-label={intl.formatMessage(dashboardMessages.hint, { label })}
					icon={Info}
					className={k().hint}
				/>
			</TooltipTrigger>

			<TooltipContent>
				{/* The hint is app content in the chrome of the tile, so a throw hides only the hint. */}
				<DashboardTileGuard label={label} onError={onError}>
					{hint}
				</DashboardTileGuard>
			</TooltipContent>
		</Tooltip>
	)
}
