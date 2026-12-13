import { Example } from '../../../../kit/index.ts'
import ALiveRun from './a-live-run.tsx'
import ALongRun from './a-long-run.tsx'
import ARequest from './a-request.tsx'
import ARunOfWork from './a-run-of-work.tsx'
import AnAgentRun from './an-agent-run.tsx'
import ParallelWork from './parallel-work.tsx'

export default function ActivityTab() {
	return (
		<>
			<Example of={ARunOfWork} box="surface" />
			<Example of={ParallelWork} box="surface" />
			<Example of={ARequest} box="surface" remount="reset" />
			<Example of={AnAgentRun} box="surface" remount="reset" />
			<Example of={ALiveRun} />
			<Example of={ALongRun} />
		</>
	)
}
