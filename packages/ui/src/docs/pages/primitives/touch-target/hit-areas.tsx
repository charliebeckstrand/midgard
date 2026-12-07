import { useState } from 'react'
import { cn } from 'ui/core'
import { TouchTarget } from 'ui/primitives/touch'

const colors = [
	{ value: 'slate', label: 'Slate', className: 'bg-slate-500' },
	{ value: 'red', label: 'Red', className: 'bg-red-500' },
	{ value: 'amber', label: 'Amber', className: 'bg-amber-500' },
	{ value: 'emerald', label: 'Emerald', className: 'bg-emerald-500' },
	{ value: 'sky', label: 'Sky', className: 'bg-sky-500' },
	{ value: 'violet', label: 'Violet', className: 'bg-violet-500' },
]

export default function HitAreas({ pointer }: { pointer: 'fine' | 'coarse' }) {
	const [color, setColor] = useState('sky')

	return (
		<fieldset
			aria-label="Label color"
			className={cn(
				// Each swatch is 16px, and the space between two swatches is 28px, so
				// the pitch is 44px, the coarse floor. The vertical padding keeps each
				// 44px hit area inside the row. The hit areas tile the row, so each hit
				// area fills half of the gap on each side, and the hit areas meet.
				'flex touch-gap-x-7 py-3.5 [--touch-target-tile-x:1]',
				// A page cannot switch the pointer media query, so the demo sets the
				// floor of the selected pointer on each hit area.
				pointer === 'fine'
					? '[&_[data-slot=touch-target]]:[--touch-target-floor:1.5rem]'
					: '[&_[data-slot=touch-target]]:[--touch-target-floor:2.75rem]',
				// The dashed box of each hit area.
				'[&_[data-slot=touch-target]]:bg-sky-500/15 [&_[data-slot=touch-target]]:outline [&_[data-slot=touch-target]]:outline-sky-500 [&_[data-slot=touch-target]]:outline-dashed',
			)}
		>
			{colors.map(({ value, label, className }) => (
				<label
					key={value}
					className={cn(
						'relative rounded-full outline-offset-2',
						'has-checked:outline-2 has-checked:outline-zinc-950 dark:has-checked:outline-white',
						'has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-blue-500',
					)}
				>
					<input
						type="radio"
						name="label-color"
						value={value}
						aria-label={label}
						checked={value === color}
						onChange={() => setColor(value)}
						className="sr-only"
					/>
					<TouchTarget>
						{/* Forced colors remove a background, so the dot keeps its hue. */}
						<span className={cn('block size-4 rounded-full forced-color-adjust-none', className)} />
					</TouchTarget>
				</label>
			))}
		</fieldset>
	)
}
