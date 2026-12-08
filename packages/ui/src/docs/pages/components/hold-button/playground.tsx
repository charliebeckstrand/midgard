import type { HoldButtonProps } from 'ui/hold-button'
import { HoldButton } from 'ui/hold-button'

export default function HoldButtonPlayground(props: HoldButtonProps) {
	return <HoldButton {...props}>Hold to publish</HoldButton>
}
