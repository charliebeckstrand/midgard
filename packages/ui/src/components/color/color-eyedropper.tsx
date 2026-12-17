'use client'

import { Pipette } from 'lucide-react'
import { useHydrated } from '../../hooks/use-hydrated'
import { useIntl } from '../../primitives/intl/context'
import { IconButton } from '../icon-button'
import { colorMessages } from './color-messages'
import { hexToHsva } from './color-utilities'
import { useColorPanelContext } from './context'

type EyeDropperResult = { sRGBHex: string }
type EyeDropperConstructor = new () => { open: () => Promise<EyeDropperResult> }

/** @internal Resolve the platform `EyeDropper` constructor, or `undefined` where unsupported. Call it on the client only. */
function getEyeDropper(): EyeDropperConstructor | undefined {
	return (window as unknown as { EyeDropper?: EyeDropperConstructor }).EyeDropper
}

/**
 * Samples a color from anywhere on screen via the `EyeDropper` API. The
 * button shows only where the API exists.
 *
 * @remarks
 * The server cannot read `window.EyeDropper`, so the server and the hydration
 * render draw no button ({@link useHydrated}). Where the API exists, the
 * render after hydration adds the button, and the hex field gives it space.
 * Where the API does not exist, the row of the panel does not move. A render
 * that does not hydrate reads the API in its first commit.
 * A dismissed picker rejects with `AbortError`, and the button ignores it.
 *
 * @internal
 */
export function ColorEyedropper({ className }: { className?: string }) {
	const intl = useIntl()

	const { setHsva } = useColorPanelContext()

	// Until hydration, the API is unknown, and the button does not show.
	const EyeDropper = useHydrated() ? getEyeDropper() : undefined

	if (!EyeDropper) return null

	const handlePick = async () => {
		try {
			const { sRGBHex } = await new EyeDropper().open()

			const parsed = hexToHsva(sRGBHex)

			if (parsed) setHsva(parsed)
		} catch {
			// The user dismissed the eyedropper (AbortError); nothing to commit.
		}
	}

	return (
		<IconButton
			data-slot="color-eyedropper"
			aria-label={intl.formatMessage(colorMessages.eyedropper)}
			icon={Pipette}
			onClick={handlePick}
			className={className}
		/>
	)
}
