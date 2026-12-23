import { Card } from 'ui/card'
import { ResizableGroup, ResizableHandle, ResizablePanel } from 'ui/resizable'

export default function ResizablePlayground() {
	return (
		<ResizableGroup className="h-48">
			<ResizablePanel defaultSize={50} minSize={20}>
				<Card className="h-full" />
			</ResizablePanel>
			<ResizableHandle />
			<ResizablePanel defaultSize={50} minSize={20}>
				<Card className="h-full" />
			</ResizablePanel>
		</ResizableGroup>
	)
}
