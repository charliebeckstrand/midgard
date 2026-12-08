import type { LinkProps } from 'ui/link'
import { Link } from 'ui/link'

export default function LinkPlayground(props: LinkProps) {
	return (
		<Link {...props} href="/button">
			See the Button page
		</Link>
	)
}
