'use client'

import { useRouter } from 'next/navigation'
import type { ComponentType } from 'react'
import { useEffect, useEffectEvent, useState } from 'react'
import type { SecondStepPending } from './second-step'
import { setSecondStepDialog } from './second-step-request'

// The dialog carries Dialog, Form, Motion, and WebAuthn. It is a chunk of its
// own, so a route does not load it until the gateway asks for the second step.
let panel: Promise<void> | undefined

// The dialog component, when its chunk is loaded.
let SecondStepPanel: ComponentType<{ pending: SecondStepPending | undefined }> | undefined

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
 * Dialog of the second step, and of the confirmation that it is still the user,
 * for `ensureSecondStep`, `ensureRecentSignIn`, and `fetchWithSecondStep`.
 * Mount it one time on a page: in the providers of the app, or in the
 * `AccountFrame` of `shared/account`.
 *
 * @remarks
 * The dialog module loads when the gateway first asks for a proof.
 * The dialog opens after the load, so it opens with its form in it. After the
 * second step, the dialog refreshes the Server Components, so they read the
 * new session. After the fifth wrong try, the gateway ends the session, and
 * the page goes to `/login?expired=true`.
 *
 * When the page goes away, also when Next hides it, an open dialog closes and
 * gives no proof. Thus the request that waits for it ends, and the next one can
 * ask again.
 */
export function SecondStepDialog() {
	const router = useRouter()

	const [pending, setPending] = useState<SecondStepPending>()

	const refresh = useEffectEvent(() => router.refresh())

	useEffect(() => {
		let mounted = true

		let current: SecondStepPending | undefined

		setSecondStepDialog(async (request) => {
			await loadPanel()

			if (!mounted) return false

			return new Promise<boolean>((resolve) => {
				const own: SecondStepPending = {
					request,
					resolve: (verified) => {
						// A proof can pass after the user closed its dialog and opened the next one.
						setPending((open) => (open === own ? undefined : open))

						if (verified) refresh()

						resolve(verified)
					},
				}

				// The dialog shows one request, so the next one ends the one before it.
				current?.resolve(false)

				current = own

				setPending(own)
			})
		})

		return () => {
			mounted = false

			setSecondStepDialog(undefined)

			current?.resolve(false)
		}
	}, [])

	return SecondStepPanel ? <SecondStepPanel pending={pending} /> : null
}
