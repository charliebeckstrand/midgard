import { Fragment, useState } from 'react'
import { Pagination, PaginationList, PaginationPage } from 'ui/pagination'
import { Stepper, StepperSeparator, StepperStep, StepperTitle } from 'ui/stepper'
import { Stack } from 'ui/structure/stack'
import { orderStatuses } from '../../../data/commerce.ts'

const statuses = Object.values(orderStatuses)

const pages = [1, 2, 3, 4, 5]

// Each host gives its mark a form through CSS. The Stepper mark is a dot, and
// the Pagination mark is a rounded box. Each mark keeps its form while it
// travels.
export default function Shapes() {
	const [page, setPage] = useState(1)

	return (
		<Stack gap="lg">
			<Stepper defaultValue={0} orientation="horizontal">
				{statuses.map((title, index) => (
					<Fragment key={title}>
						{index > 0 && <StepperSeparator />}
						<StepperStep value={index}>
							<StepperTitle>{title}</StepperTitle>
						</StepperStep>
					</Fragment>
				))}
			</Stepper>
			<Pagination>
				<PaginationList>
					{pages.map((item) => (
						<PaginationPage key={item} current={item === page} onClick={() => setPage(item)}>
							{item}
						</PaginationPage>
					))}
				</PaginationList>
			</Pagination>
		</Stack>
	)
}
