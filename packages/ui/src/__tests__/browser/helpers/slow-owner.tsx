import { startTransition, useState } from 'react'
import { Drawer, DrawerPanel, DrawerTitle } from '../../../components/drawer'

/** One part of a page that takes 20 ms to render. `open` makes it render with the owner. */
function SlowPart({ open }: { open: boolean }) {
	const end = performance.now() + 20

	while (performance.now() < end);

	return <i data-open={open} />
}

const SLOW_PARTS = Array.from({ length: 10 }, (_, part) => `part-${part}`)

/**
 * The owner of an open Drawer that answers a close in a transition, as a router
 * that holds the open state in the address does. The page renders for about
 * 200 ms before the answer commits. `data-asks` on the panel counts the answers.
 */
export function SlowOwner({ refuses = false }: { refuses?: boolean }) {
	const [state, setState] = useState({ open: true, asks: 0 })

	return (
		<>
			{SLOW_PARTS.map((part) => (
				<SlowPart key={part} open={state.open} />
			))}
			<Drawer
				open={state.open}
				onOpenChange={(open) =>
					startTransition(() => setState(({ asks }) => ({ open: refuses || open, asks: asks + 1 })))
				}
			>
				<DrawerPanel height="half" data-asks={state.asks}>
					<DrawerTitle>Swipe</DrawerTitle>
				</DrawerPanel>
			</Drawer>
		</>
	)
}
