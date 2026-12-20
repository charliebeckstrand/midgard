import { Button } from 'ui/button'
import { Kbd } from 'ui/kbd'

export default function InsideAButton() {
	return <Button suffix={<Kbd>⌘O</Kbd>}>Open</Button>
}
