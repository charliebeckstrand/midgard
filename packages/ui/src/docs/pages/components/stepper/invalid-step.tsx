import { Fragment } from 'react'
import { Stepper, StepperSeparator, StepperStep, StepperTitle } from 'ui/stepper'
import { steps } from './steps.ts'

export default function InvalidStep() {
	return (
		<Stepper defaultValue={2}>
			{steps.map((title, index) => (
				<Fragment key={title}>
					{index > 0 && <StepperSeparator />}
					<StepperStep value={index} invalid={index === 1}>
						<StepperTitle>{title}</StepperTitle>
					</StepperStep>
				</Fragment>
			))}
		</Stepper>
	)
}
