import { Star } from 'lucide-react'
import type { IconProps } from 'ui/icon'
import { Icon } from 'ui/icon'

export default function IconPlayground(props: IconProps) {
	return <Icon {...props} icon={<Star />} />
}
