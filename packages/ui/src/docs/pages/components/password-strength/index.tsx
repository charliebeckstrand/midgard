import api from 'virtual:docs/api/components/password-strength'
import { ApiTable, Example, ExamplePlayground, FrameDefaults } from '../../../kit/index.ts'
import CustomRules from './custom-rules.tsx'
import MinimumStrength from './minimum-strength.tsx'
import PasswordStrengthPlayground from './playground.tsx'
import WithInput from './with-input.tsx'

export default function PasswordStrengthPage() {
	return (
		<FrameDefaults box="column">
			<ExamplePlayground of={PasswordStrengthPlayground} api={api} />
			<Example of={WithInput} />
			<Example of={CustomRules} />
			<Example of={MinimumStrength} />
			<ApiTable api={api} />
		</FrameDefaults>
	)
}
