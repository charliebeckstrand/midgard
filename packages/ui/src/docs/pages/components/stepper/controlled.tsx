import { Fragment, useState } from 'react'
import { Stepper, StepperSeparator, StepperStep, StepperTitle } from 'ui/stepper'
import { Text } from 'ui/text'
import { steps } from './steps.ts'

export default function Controlled() {
	const [step, setStep] = useState(1)

	return (
		<>
			<Stepper value={step} onValueChange={setStep}>
				{steps.map((title, index) => (
					<Fragment key={title}>
						{index > 0 && <StepperSeparator />}
						<StepperStep value={index}>
							<StepperTitle>{title}</StepperTitle>
						</StepperStep>
					</Fragment>
				))}
			</Stepper>
			<Text>Value: {steps[step]}</Text>
		</>
	)
}
