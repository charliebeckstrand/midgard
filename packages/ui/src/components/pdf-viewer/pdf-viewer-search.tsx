'use client'

import { ChevronDown, ChevronUp, Search } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import { useRef, useState } from 'react'
import { useA11yLiveRegion } from '../../hooks/a11y/use-a11y-live-region'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/pdf-viewer'
import { isComposing } from '../../utilities/is-composing'
import { IconButton } from '../icon-button'
import { Popover, PopoverContent, PopoverTrigger } from '../popover'
import { SearchInput } from '../search-input'
import { usePdfViewerSearchContext } from './context'
import { pdfViewerMessages } from './pdf-viewer-messages'

/** Props for {@link PdfViewerSearch}. @internal */
type PdfViewerSearchProps = {
	/** Disables the control while the document has no page, as the other controls of the toolbar are. */
	disabled: boolean
}

/**
 * The search control of the toolbar: a button that opens a panel, and the panel. The panel
 * holds the field, the position of the current match, and the two steps.
 *
 * @remarks It renders nothing where the search is not offered, so the toolbar renders it
 * without a test of its own. The toolbar then reads nothing of the search, and a key that the
 * reader types does not render the rest of the bar again.
 *
 * The panel is a non-modal `Popover`. A press on the page closes it, and the matches stay on
 * the page while the query is there. The button keeps the wash of a held control while the
 * query is there, so the reader can see why the page has marks. `Escape` in the field clears
 * the query, and the next `Escape` closes the panel. `Enter` steps to the next match, and
 * `Shift+Enter` to the previous match.
 * @internal
 */
export function PdfViewerSearch({ disabled }: PdfViewerSearchProps) {
	const { offered, query, setQuery, reading, textless, total, current, next, previous } =
		usePdfViewerSearchContext()

	const intl = useIntl()

	const [open, setOpen] = useState(false)

	// A document that leaves closes the panel, and the next document must not open it again.
	if (disabled && open) setOpen(false)

	// The panel gives the field the focus at each open (`initialFocus`).
	const fieldRef = useRef<HTMLInputElement | null>(null)

	const status = useA11yLiveRegion({ className: k().search.count })

	if (!offered) return null

	function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
		if (event.key !== 'Enter' || isComposing(event)) return

		event.preventDefault()

		if (event.shiftKey) previous()
		else next()
	}

	// The steps wrap at each end of the document, so they wait for the last page.
	const noStep = reading || current === null

	// The total grows while the search reads, so the live region speaks it once, at the end.
	function statusText() {
		if (reading) return intl.formatMessage(pdfViewerMessages.searching)

		if (textless) return intl.formatMessage(pdfViewerMessages.noText)

		if (current === null) return intl.formatMessage(pdfViewerMessages.noMatches)

		return intl.formatMessage(pdfViewerMessages.matchOfTotal, { current: current + 1, total })
	}

	return (
		<Popover
			// Centered under the control. The panel shifts to stay in the viewport at an edge.
			placement="bottom"
			open={open}
			onOpenChange={setOpen}
		>
			<PopoverTrigger>
				<IconButton
					variant="plain"
					lockable={false}
					tooltip
					aria-label={intl.formatMessage(pdfViewerMessages.search)}
					icon={<Glyph icon={Search} />}
					active={query !== ''}
					data-slot="pdf-viewer-search-trigger"
					disabled={disabled}
				/>
			</PopoverTrigger>
			<PopoverContent
				initialFocus={() => fieldRef.current}
				aria-label={intl.formatMessage(pdfViewerMessages.search)}
				data-slot="pdf-viewer-search"
			>
				<div className={k().search.bar}>
					<SearchInput
						ref={fieldRef}
						variant="outline"
						aria-label={intl.formatMessage(pdfViewerMessages.searchQuery)}
						value={query}
						onValueChange={setQuery}
						onKeyDown={handleKeyDown}
						className={k().search.field}
					/>
					<div className={k().search.steps}>
						{/* The live region is always in the tree, so the first change of its text is spoken. */}
						<span data-slot="pdf-viewer-search-status" {...status}>
							{query === '' ? null : statusText()}
						</span>
						<IconButton
							variant="plain"
							size="xs"
							className={k().search.step}
							lockable={false}
							tooltip
							aria-label={intl.formatMessage(pdfViewerMessages.previousMatch)}
							icon={<Glyph icon={ChevronUp} />}
							disabled={noStep}
							onClick={previous}
						/>
						<IconButton
							variant="plain"
							size="xs"
							className={k().search.step}
							lockable={false}
							tooltip
							aria-label={intl.formatMessage(pdfViewerMessages.nextMatch)}
							icon={<Glyph icon={ChevronDown} />}
							disabled={noStep}
							onClick={next}
						/>
					</div>
				</div>
			</PopoverContent>
		</Popover>
	)
}
