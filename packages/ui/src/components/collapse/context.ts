'use client'

import { createContext } from '../../core/create-context'
import type { A11yDisclosure } from '../../hooks/a11y/use-a11y-disclosure'
import type { Mount } from '../../primitives/mount'

type CollapseAnimation = 'fade' | 'slide' | false

type CollapseContextValue = {
	open: boolean
	toggle: () => void
	animate: CollapseAnimation
	mount: Mount
	/** The root's arrival callback, raised by the panel that owns the motion. */
	onOpenComplete?: () => void
	/** The root's rest callback for a close, raised by the panel that owns the motion. */
	onCloseComplete?: () => void
	triggerProps: A11yDisclosure['triggerProps']
	panelProps: A11yDisclosure['panelProps']
}

const collapse = createContext<CollapseContextValue>('Collapse')

/** The state of the enclosing {@link Collapse}, which {@link useCollapseContext} reads. */
export const CollapseContext = collapse[0]

/**
 * Reads the enclosing {@link Collapse} state: its open flag and `toggle`, the resolved
 * `animate` and `mount` policies, the root's arrival and close callbacks, and the a11y
 * `triggerProps`/`panelProps` wiring. The `aria-controls` of `triggerProps` names
 * the panel only while the panel is in the DOM.
 *
 * @remarks
 * Must be called inside `<Collapse>`; throws otherwise. Powers `<CollapseTrigger>`
 * and `<CollapsePanel>`, and is exposed for custom trigger/panel compositions.
 */
export const useCollapseContext = collapse[1]
