import { Heart } from 'lucide-react'
import type { IconButtonProps } from 'ui/icon-button'
import { IconButton } from 'ui/icon-button'

type IconButtonPlaygroundProps = Pick<IconButtonProps, 'variant' | 'color' | 'size' | 'loading'> & {
	animate?: boolean
	defaultPressed?: boolean
	disabled?: boolean
	// A toggle ignores `active`, so the page omits its field.
	active?: never
}

export default function IconButtonPlayground(props: IconButtonPlaygroundProps) {
	return (
		<IconButton
			defaultPressed={false}
			{...props}
			icon={<Heart />}
			pressedIcon={<Heart fill="currentColor" />}
			aria-label="Favorite"
			tooltip
		/>
	)
}
