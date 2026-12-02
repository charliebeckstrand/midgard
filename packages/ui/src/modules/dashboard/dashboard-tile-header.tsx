'use client'

import { type ReactNode, type RefObject, useEffect, useState } from 'react'
import { CardDescription, CardTitle } from '../../components/card'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/tooltip'
import { useEscapeLayer } from '../../hooks/use-escape-layer'
import { useTruncation } from '../../hooks/use-truncation'
import { k } from '../../recipes/kata/dashboard'
import { hasContent } from '../../utilities/children'
import { DashboardTileGuard } from './dashboard-tile-boundary'
import { DashboardTileHint } from './dashboard-tile-hint'

/**
 * The hint button of a tile. A keyboard focus on it shows the hint in a
 * tooltip of its own, so the reveal of the title does not also show.
 */
const HINT_SELECTOR = '[data-slot=dashboard-tile-hint]'

/**
 * Whether the keyboard focus is in `scope`, until an Escape press. The focus
 * must match `:focus-visible`, so a click that focuses a widget of the tile
 * shows no reveal. A focus on the hint button does not count, because the
 * hint shows there. Escape puts the reveal away until the focus leaves the
 * scope (WCAG 1.4.13), as it closes a `Tooltip`.
 *
 * @param scope - The tile. A focus on any of its controls or of its widget counts.
 * @param enabled - Whether the reveal has text to show. A reveal with none takes no Escape press.
 * @internal
 */
function useKeyboardFocusWithin(scope: RefObject<HTMLElement | null>, enabled: boolean): boolean {
	const [focused, setFocused] = useState(false)

	const [dismissed, setDismissed] = useState(false)

	// Adjusted during render: the focus that the press dismissed has left the scope.
	if (dismissed && !focused) setDismissed(false)

	useEscapeLayer({
		open: enabled && focused && !dismissed,
		layered: false,
		onDismiss: () => setDismissed(true),
	})

	useEffect(() => {
		const node = scope.current

		if (!node) return

		const focusIn = (event: FocusEvent) => {
			const target = event.target

			setFocused(
				target instanceof Element &&
					target.matches(':focus-visible') &&
					!target.matches(HINT_SELECTOR),
			)
		}

		const focusOut = (event: FocusEvent) => {
			if (!node.contains(event.relatedTarget as Node | null)) setFocused(false)
		}

		node.addEventListener('focusin', focusIn)

		node.addEventListener('focusout', focusOut)

		return () => {
			node.removeEventListener('focusin', focusIn)

			node.removeEventListener('focusout', focusOut)
		}
	}, [scope])

	return focused && !dismissed
}

/** Props for {@link DashboardTileHeader}. @internal */
export type DashboardTileHeaderProps = {
	/** The name of the tile. */
	label: string
	/** The id of the title element, which names the tile. */
	titleId: string
	/** The heading of the tile. */
	title?: string
	/** The muted line under the bar. */
	description?: ReactNode
	/** The text of the tooltip of the hint button, after the title. */
	hint?: ReactNode
	/** The app controls, after the title and the hint button. */
	actions?: ReactNode
	/** The control that clears the selection of the tile, before the actions. */
	clear?: ReactNode
	/** The element where the widget puts its own controls, after the actions. */
	widget?: ReactNode
	/** The drag grip in edit mode, or `null`. */
	handle: ReactNode
	/** The standard controls of the tile, at the far end of the bar. */
	controls?: ReactNode
	/** The tile shell. A keyboard focus in it shows the truncation reveal. */
	shell: RefObject<HTMLElement | null>
	/** Edit mode is on, so the truncation reveal stays closed. */
	editing: boolean
	/** Receives each error that a guard of the header catches. */
	onError: (error: unknown) => void
}

/**
 * The header of a tile. The bar holds the drag grip, the title, the hint
 * button, the actions, the controls of the widget, and the standard controls.
 * The standard controls come last, so the expand control is at the far end of
 * the bar. The description goes under the bar, so each control centers on the
 * line of the title. The grip enters and leaves with edit mode in the same bar.
 * The content box therefore keeps its height, and a widget never re-lays out on
 * the switch.
 *
 * The title and the description each clip to one line. While a line truncates,
 * a hover of either line, and a keyboard focus in the tile, show the text of
 * each line that truncates in a tooltip (WCAG 1.4.10). The keyboard reveal
 * opens on the first line. The title is not focusable, so the keyboard reaches
 * it through the controls and the widget of the tile. This is the reveal of the
 * chart header and the grid header. The title names the tile, so the tooltip
 * adds no description. In edit mode the reveal stays closed.
 *
 * The header is outside the boundaries of the content box. The description, the
 * hint, and the actions of the app therefore each get a guard. A throw in one
 * does not reach the board.
 *
 * @internal
 */
export function DashboardTileHeader({
	label,
	titleId,
	title,
	description,
	hint,
	actions,
	clear,
	widget,
	handle,
	controls,
	shell,
	editing,
	onError,
}: DashboardTileHeaderProps) {
	const slots = k()

	// The tile arms the measure of each line: a hover of a line is in the tile,
	// and the keyboard focus that shows the reveal is on a control of the tile.
	const [titleRef, titleCut] = useTruncation<HTMLHeadingElement>({ armRef: shell })

	const [descriptionRef, descriptionCut] = useTruncation<HTMLParagraphElement>({ armRef: shell })

	const enabled = (titleCut || descriptionCut) && !editing

	const held = useKeyboardFocusWithin(shell, enabled)

	const hasTitle = title !== undefined

	const hasDescription = hasContent(description)

	// The text of each line that truncates. Each line shows all of it, so a hover
	// of either line reads the whole header.
	const reveal = (
		<TooltipContent>
			{titleCut && <span className="block">{title}</span>}

			{/* The copy of the description renders outside the guard of the line, so it takes a guard of its own. */}
			{descriptionCut && hasDescription && (
				<DashboardTileGuard label={label} onError={onError}>
					<span className="block">{description}</span>
				</DashboardTileGuard>
			)}
		</TooltipContent>
	)

	return (
		<div data-slot="card-header" className={slots.header}>
			<div className={slots.bar}>
				{handle}

				<div className={slots.lead}>
					{hasTitle && (
						<Tooltip echo disabled={!enabled} open={held}>
							<TooltipTrigger>
								<CardTitle ref={titleRef} id={titleId} level={3} className={slots.line}>
									{title}
								</CardTitle>
							</TooltipTrigger>

							{reveal}
						</Tooltip>
					)}

					{hasContent(hint) && <DashboardTileHint label={label} hint={hint} onError={onError} />}
				</div>

				<div data-slot="dashboard-tile-actions" className={slots.actions}>
					{clear}

					{hasContent(actions) && (
						<DashboardTileGuard label={label} onError={onError}>
							{actions}
						</DashboardTileGuard>
					)}
				</div>

				{widget}

				{controls}
			</div>

			{hasDescription && (
				<DashboardTileGuard label={label} onError={onError}>
					<Tooltip echo disabled={!enabled} open={!hasTitle && held}>
						<TooltipTrigger>
							<CardDescription ref={descriptionRef} className={slots.line}>
								{description}
							</CardDescription>
						</TooltipTrigger>

						{reveal}
					</Tooltip>
				</DashboardTileGuard>
			)}
		</div>
	)
}
