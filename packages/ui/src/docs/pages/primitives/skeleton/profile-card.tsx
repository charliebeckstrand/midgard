import { Avatar, AvatarSkeleton } from 'ui/avatar'
import { Card, CardBody, CardHeader } from 'ui/card'
import { Heading, HeadingSkeleton } from 'ui/heading'
import { ReadyReveal } from 'ui/primitives/ready-reveal'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text, TextSkeleton } from 'ui/text'
import { person } from '../../../data/people.ts'

const arlene = person(2)

export default function ProfileCard() {
	return (
		<Card>
			<CardHeader>
				<Flex gap="md">
					<ReadyReveal ready={false} placeholder={<AvatarSkeleton />}>
						<Avatar initials={arlene.initials} />
					</ReadyReveal>
					<Stack gap="xs" flex="1">
						<ReadyReveal ready={false} placeholder={<HeadingSkeleton level={3} />}>
							<Heading level={3}>{arlene.name}</Heading>
						</ReadyReveal>
						<ReadyReveal ready={false} placeholder={<TextSkeleton />}>
							<Text tone="muted">Senior engineer</Text>
						</ReadyReveal>
					</Stack>
				</Flex>
			</CardHeader>
			<CardBody>
				<ReadyReveal ready={false} placeholder={<TextSkeleton />}>
					<Text tone="muted">Arlene builds design systems and component libraries.</Text>
				</ReadyReveal>
			</CardBody>
		</Card>
	)
}
