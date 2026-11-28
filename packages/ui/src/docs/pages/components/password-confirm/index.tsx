import api from 'virtual:docs/api/components/password-confirm'
import { ApiTable, Example, ExamplePlayground, FrameDefaults } from '../../../kit/index.ts'
import InAForm from './in-a-form.tsx'
import PasswordConfirmPlayground from './playground.tsx'
import WithStrengthMeter from './with-strength-meter.tsx'

export default function PasswordConfirmPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={PasswordConfirmPlayground} api={api} />
			<Example of={WithStrengthMeter} />
			<Example of={InAForm} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
