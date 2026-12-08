'use client'

import { PresenceContext } from 'motion/react'
import type { ContextType, ReactNode } from 'react'
import { use, useMemo } from 'react'

/** The value of the presence context of Motion. */
type Presence = NonNullable<ContextType<typeof PresenceContext>>

/** The registration of an element outside an `AnimatePresence`, which nothing waits for. */
const noRegister = () => () => {}

/**
 * Keeps the Motion values of each `m` element in the subtree when React shows
 * the subtree again.
 *
 * @remarks
 * When a hidden `<Activity>` or a Suspense boundary shows its subtree again,
 * Motion mounts each element again. Motion then sets each value back to its
 * `initial` value, so that the enter animation plays again. An open panel then
 * goes to the closed height and opens again. `keepValuesOnRemount` on the
 * presence context stops that reset. Each element keeps the value that it had
 * when the subtree hid.
 *
 * The value copies the presence of the nearest `AnimatePresence` child above,
 * so an exit, `useIsPresent`, and the registration of an exit still work. Put
 * it inside an `AnimatePresence`, because each child of an `AnimatePresence`
 * gets a new presence context without the flag.
 *
 * Only the first mount of an element plays its `initial`. A value of `false`
 * there still stops that entrance.
 *
 * @internal
 */
export function MountKeepValues({ children }: { children: ReactNode }) {
	const outer = use(PresenceContext)

	const value = useMemo<Presence>(
		() =>
			outer === null
				? { id: 'keep-values', isPresent: true, register: noRegister, keepValuesOnRemount: true }
				: { ...outer, keepValuesOnRemount: true },
		[outer],
	)

	return <PresenceContext value={value}>{children}</PresenceContext>
}
