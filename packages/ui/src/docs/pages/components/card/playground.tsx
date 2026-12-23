import { Button } from 'ui/button'
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from 'ui/card'

export default function CardPlayground() {
	return (
		<Card>
			<CardHeader>
				<CardTitle>Project settings</CardTitle>
				<CardDescription>Manage your project configuration.</CardDescription>
			</CardHeader>
			<CardBody>
				<Button>Save</Button>
			</CardBody>
		</Card>
	)
}
