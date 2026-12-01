'use client'

import type { ComponentProps, ReactNode } from 'react'
import { dataAttr } from '../../core/data-attr'
import { useOpenComplete } from '../../hooks/use-open-complete'
import { useReportedChange } from '../../hooks/use-reported-change'
import * as m from '../../primitives/motion/motion-elements'
import { MountHold } from '../../primitives/mount'
import {
	MountPresence,
	type MountPresenceMotion,
	type MountPresenceTargets,
} from '../../primitives/mount/mount-presence'
import { useMountHold } from '../../primitives/mount/use-mount'
import { k } from '../../recipes/kata/collapse'
import { useCollapseContext } from './context'

/**
 * Props for {@link CollapsePanel}. The outer `<div>` of the panel takes the
 * rest, except the keys that Motion gives a meaning of its own. `className`
 * goes to the inner body.
 */
export type CollapsePanelProps = Omit<
	ComponentProps<'div'>,
	'children' | 'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'
> & {
	children: ReactNode
}

/**
 * Collapsible content panel for the {@link Collapse} compound API. Reads
 * `open`, the resolved `animate` mode, and the `mount` policy from context. It
 * animates height via `AnimatePresence`. `'fade'` adds opacity, and `'slide'`
 * moves the content down with the panel edge. The `false` mode renders
 * synchronously without motion. Honors reduced-motion. The panel clips its
 * content only while its height moves, so at rest an outline, a ring, or a
 * shadow at the edge of the content shows in full. The panel stamps `data-open`
 * while it is open.
 *
 * The panel adds nothing to the intrinsic width of the collapse. In a host that
 * fits its content, the collapse thus keeps one width while the panel opens.
 * The panel text wraps at that width. Content that cannot wrap, such as a wide
 * table, needs a width on the collapse.
 *
 * `className` goes to an inner body, as for `AccordionPanel`, and not to the
 * element whose height moves. A padding there thus stays inside the height
 * that animates, so the panel closes to zero and opens with no jump. The
 * other props go to the outer element.
 *
 * @remarks
 * Under the default `mount="active"` the panel unmounts while closed, so
 * reopening resets its state. `always` and `lazy` instead hold it in
 * `<Activity mode="hidden">`: state preserved, effects torn down. A held panel
 * stays mounted, so it animates between its open and closed states in place
 * rather than entering and exiting. It drops into the hold only once the
 * closing height transition lands: `display: none` cannot animate, so the hold
 * has to wait for it.
 */
export function CollapsePanel({ children, className, ...props }: CollapsePanelProps) {
	const { open, animate, mount, onOpenComplete, onCloseComplete, panelProps } = useCollapseContext()

	const hold = useMountHold(open, mount, { defer: animate !== false })

	// The preset itself rather than its key, so one `undefined` covers `animate={false}`
	// and narrows every read below it.
	const preset = animate === false ? undefined : k.motion[animate]

	// The arrival target the motion library hands back on the way in, compared by
	// identity. Presets are module constants, so the identity holds.
	const { report, onAnimationComplete } = useOpenComplete(open, preset?.animate, onOpenComplete)

	// No transition to land, so the open itself is the arrival. Routed through
	// the transition watcher rather than an `open` effect, so a panel that mounts
	// already open announces nothing. The animated branches keep that contract
	// for free, because the motion library plays no entrance on mount.
	useReportedChange(open, (next) => {
		if (preset) return

		if (next) report()
		else onCloseComplete?.()
	})

	// The exit lands on the same handler as the enter. The motion library hands
	// back the preset's own `exit` on the way out, held or unheld.
	const landed = (definition: unknown) => {
		if (preset && definition === preset.exit) onCloseComplete?.()

		onAnimationComplete(definition)
	}

	// The panel takes only the id that the trigger's `aria-controls` points to.
	// The disclosure pattern gives the panel no role, and a named section is a
	// region landmark, so each panel would add one landmark to the page.
	const { id } = panelProps

	// One shape for the unheld and the held panel; only how it animates differs.
	// The consumer props spread first, so the id wiring and the motion win.
	const panel = (motionProps: MountPresenceMotion, contentProps?: MountPresenceTargets) => (
		<m.div
			data-slot="collapse-panel"
			{...props}
			id={id}
			{...motionProps}
			data-open={dataAttr(open)}
			className={k().panel}
		>
			{/* The `slide` content moves inside the clip, so it is the body itself. */}
			{contentProps ? (
				<m.div data-slot="collapse-body" {...contentProps} className={className}>
					{children}
				</m.div>
			) : (
				<div data-slot="collapse-body" className={className}>
					{children}
				</div>
			)}
		</m.div>
	)

	// `slide` moves the content inside the clip of the panel. The panel element
	// alone lands the transition, so the content takes no completion handler.
	const content = preset && 'content' in preset ? preset.content : undefined

	if (!preset) {
		if (!hold.present) return null

		return (
			<MountHold hold={hold} name="collapse-panel">
				<div
					data-slot="collapse-panel"
					{...props}
					id={id}
					data-open={dataAttr(open)}
					className={k().panel}
				>
					<div data-slot="collapse-body" className={className}>
						{children}
					</div>
				</div>
			</MountHold>
		)
	}

	return (
		<MountPresence
			open={open}
			hold={hold}
			preset={preset}
			name="collapse-panel"
			onAnimationComplete={landed}
		>
			{(motionProps, targets) => panel(motionProps, content && targets(content))}
		</MountPresence>
	)
}
