'use client'

import type { ChangeEvent } from 'react'
import { cn } from '../../core/cn'
import { useIdScope } from '../../hooks/use-id-scope'
import { useIntl } from '../../primitives/intl/use-intl'
import { k } from '../../recipes/kata/color-panel'
import { clamp } from '../../utilities/clamp'
import { ControlContext, useControl } from '../control/context'
import { Input } from '../input'
import { colorMessages } from './color-messages'
import { hsvaToRgba, rgbaToHsva } from './color-utilities'
import { useColorPanelContext } from './context'
import { useColorField } from './use-color-field'

type Channel = 'r' | 'g' | 'b' | 'a'

const RGB: ReadonlyArray<'r' | 'g' | 'b'> = ['r', 'g', 'b']

/**
 * Per-channel RGB(A) numeric entry, two-way bound to the panel's color.
 *
 * @remarks The channel inputs are sub-parts, not the field control. They opt
 * out of an enclosing `<Control>` / `<Field>`, so they do not take its
 * `required`, `aria-describedby` or validation state. They keep its variant.
 *
 * @internal
 */
export function ColorChannelInputs() {
	const intl = useIntl()

	const { hsva, setHsva, alpha, disabled, readOnly } = useColorPanelContext()

	const control = useControl()

	const scope = useIdScope()

	const rgba = hsvaToRgba(hsva)

	// What each field shows at rest, derived from the live color.
	const derived = {
		r: String(rgba.r),
		g: String(rgba.g),
		b: String(rgba.b),
		a: String(Math.round(hsva.a * 100)),
	} satisfies Record<Channel, string>

	const { draftProps, setDraft } = useColorField(derived)

	// Alpha enters as a 0–100 percentage and writes `hsva.a` directly; RGB
	// channels clamp to 0–255 and round-trip through rgba to recompute hue.
	const commit = (channel: Channel, raw: string) => {
		if (raw.trim() === '') return

		const parsed = Number(raw)

		if (Number.isNaN(parsed)) return

		if (channel === 'a') {
			setHsva((prev) => ({ ...prev, a: clamp(Math.round(parsed), 0, 100) / 100 }))

			return
		}

		setHsva(rgbaToHsva({ ...rgba, [channel]: clamp(Math.round(parsed), 0, 255) }))
	}

	const handleChange = (channel: Channel) => (event: ChangeEvent<HTMLInputElement>) => {
		const raw = event.target.value

		setDraft(channel, raw)

		commit(channel, raw)
	}

	const field = (channel: Channel) => (
		<div key={channel} className={k().field}>
			{/* The label holds the full name of the input, and the visible letter
			    starts that name ("R channel", "Alpha channel"). */}
			<label className={k().label} htmlFor={scope.sub(channel)}>
				<span aria-hidden="true">{channel.toUpperCase()}</span>
				<span className="sr-only">
					{channel === 'a'
						? intl.formatMessage(colorMessages.alphaChannel)
						: intl.formatMessage(colorMessages.channel, { channel: channel.toUpperCase() })}
				</span>
			</label>
			<Input
				{...draftProps(channel)}
				id={scope.sub(channel)}
				onChange={handleChange(channel)}
				disabled={disabled}
				readOnly={readOnly}
				variant={control?.variant}
				data-slot="color-channel-input"
				data-channel={channel}
				type="number"
				inputMode="numeric"
				min={0}
				max={channel === 'a' ? 100 : 255}
				className="tabular-nums"
			/>
		</div>
	)

	return (
		<ControlContext value={undefined}>
			<div className={cn(k().channels, alpha ? 'grid-cols-4' : 'grid-cols-3')}>
				{RGB.map((channel) => field(channel))}
				{alpha && field('a')}
			</div>
		</ControlContext>
	)
}
