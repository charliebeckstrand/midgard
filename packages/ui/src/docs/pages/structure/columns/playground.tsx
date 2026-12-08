import { Card } from 'ui/card'
import type { ColumnsProps } from 'ui/structure/columns'
import { Columns } from 'ui/structure/columns'

export default function ColumnsPlayground(props: ColumnsProps) {
	return (
		<Columns {...props}>
			<Card>One</Card>
			<Card>Two</Card>
			<Card>Three</Card>
			<Card>Four</Card>
			<Card>Five</Card>
			<Card>Six</Card>
		</Columns>
	)
}
