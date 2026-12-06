import { useState } from 'react'
import { Button } from 'ui/button'
import { PdfViewer } from 'ui/pdf-viewer'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { pages, regions } from './statement.ts'

export default function DrivenFromAList() {
	const [active, setActive] = useState<string | null>('remit')

	return (
		<Stack gap="md">
			<Flex wrap gap="sm">
				{regions.map((region) => (
					<Button
						key={region.id}
						variant={active === region.id ? 'solid' : 'outline'}
						aria-pressed={active === region.id}
						onClick={() => setActive(active === region.id ? null : region.id)}
					>
						{region.label}
					</Button>
				))}
			</Flex>
			<PdfViewer
				pages={pages}
				highlights={regions}
				activeHighlightId={active}
				onActiveHighlightIdChange={setActive}
				aria-label="Invoice 1043"
			/>
		</Stack>
	)
}
