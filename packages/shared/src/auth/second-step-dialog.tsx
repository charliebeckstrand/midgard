'use client'

import { useRouter } from 'next/navigation'
import type { ComponentType } from 'react'
import { useEffect, useState } from 'react'
import type { SecondStepPending } from './second-step'
import { setSecondStepDialog } from './second-step-request'

// The dialog carries Dialog, Form, Motion, and WebAuthn. It is a chunk of its
// own, so a route does not load it until the gateway asks for the second step.
let panel: Promise<void> | undefined

// The dialog component, when its chunk is loaded.
let SecondStepPanel: ComponentType<{ open: boolean; pending: SecondStepPending }> | undefined

function loadPanel(): Promise<void> {
	panel ??= import('./second-step').then(
		(module) => {
			SecondStepPanel = module.SecondStepPanel
		},
		(error: unknown) => {
			// The next request for the second step tries the load again.
			panel = undefined

			throw error
		},
	)

	return panel
}

/**
 * Dialog of the second step, for `ensureSecondStep` and
 * `fetchWithSecondStep`. Mount it one time, in the providers of the app.
 *
 * @remarks
 * The dialog module loads when the gateway first asks for the second step.
 * The dialog opens after the load, so it opens with its form in it. After the
 * second step, the dialog refreshes the Server Components, so they read the
 * new session. After the fifth wrong try, the gateway ends the session, and
 * the page goes to `/login?expired=true`.
 */
export function SecondStepDialog() {
	const router = useRouter()

	const [open, setOpen] = useState(false)

	// The last request stays when the dialog closes, so the form shows until the end of the exit.
	const [pending, setPending] = useState<SecondStepPending>()

	useEffect(() => {
		setSecondStepDialog(async (methods, email) => {
			await loadPanel()

			return new Promise<boolean>((resolve) => {
				setPending({
					methods,
					email,
					resolve: (verified) => {
						setOpen(false)

						if (verified) router.refresh()

						resolve(verified)
					},
				})

				setOpen(true)
			})
		})

		return () => setSecondStepDialog(undefined)
	}, [router])

	return SecondStepPanel && pending ? <SecondStepPanel open={open} pending={pending} /> : null
}
