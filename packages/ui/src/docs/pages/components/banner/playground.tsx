import type { BannerProps } from 'ui/banner'
import { Banner } from 'ui/banner'

export default function BannerPlayground(props: BannerProps) {
	return <Banner title="New version available" closable={false} {...props} />
}
