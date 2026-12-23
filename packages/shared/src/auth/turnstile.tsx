'use client'

import Script from 'next/script'
import { useEffect, useRef, useState } from 'react'

type TurnstileApi = {
	render: (
		container: HTMLElement,
		options: {
			sitekey: string
			callback: (token: string) => void
			'expired-callback': () => void
			'error-callback': () => void
		},
	) => string
	remove: (widgetId: string) => void
}

declare global {
	interface Window {
		turnstile?: TurnstileApi
	}
}

type TurnstileProps = {
	siteKey: string
	/** Gets the token when the check passes, and `null` when the token expires or the check fails. */
	onToken: (token: string | null) => void
}

/**
 * Cloudflare Turnstile widget. It shows the check and gives its token to `onToken`.
 *
 * @remarks
 * A new `onToken` makes a new widget, so give a stable function, such as a state setter.
 * A token is good for one sign-up. Mount a new widget (a new `key`) to get a new token.
 *
 * With Cache Components, Next keeps the page that a navigation leaves, and hides
 * it. The widget goes away with its token when the page hides. A return to the
 * page makes a new widget.
 */
export function Turnstile({ siteKey, onToken }: TurnstileProps) {
	const container = useRef<HTMLDivElement>(null)

	const [ready, setReady] = useState(false)

	useEffect(() => {
		const { turnstile } = window

		if (!ready || !turnstile || !container.current) return

		const widget = turnstile.render(container.current, {
			sitekey: siteKey,
			callback: onToken,
			'expired-callback': () => onToken(null),
			'error-callback': () => onToken(null),
		})

		return () => {
			turnstile.remove(widget)

			onToken(null)
		}
	}, [ready, siteKey, onToken])

	return (
		<>
			<Script
				src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
				onReady={() => setReady(true)}
			/>
			<div ref={container} className="flex justify-center" />
		</>
	)
}
