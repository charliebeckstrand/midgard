import { Sparkline } from 'ui/sparkline'
import { series } from './series.ts'

export default function SparklinePlayground() {
	return <Sparkline data={series} aria-label="Weekly signups, up over 12 weeks" />
}
