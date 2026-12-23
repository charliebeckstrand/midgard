import { Heart } from 'lucide-react'
import { IconButton } from 'ui/icon-button'

export default function IconButtonPlayground() {
	return (
		<IconButton
			defaultPressed={false}
			icon={<Heart />}
			pressedIcon={<Heart fill="currentColor" />}
			aria-label="Favorite"
			tooltip
		/>
	)
}
