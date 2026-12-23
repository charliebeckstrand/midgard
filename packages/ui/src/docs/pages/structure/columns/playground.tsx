import { Card } from 'ui/card'
import { Columns } from 'ui/structure/columns'

export default function ColumnsPlayground() {
	return (
		<Columns columns={3}>
			<Card>One</Card>
			<Card>Two</Card>
			<Card>Three</Card>
			<Card>Four</Card>
			<Card>Five</Card>
			<Card>Six</Card>
		</Columns>
	)
}
