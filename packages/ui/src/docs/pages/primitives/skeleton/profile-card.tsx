import { Avatar, AvatarSkeleton } from 'ui/avatar'
import { Card, CardBody, CardHeader } from 'ui/card'
import { Heading, HeadingSkeleton } from 'ui/heading'
import { Reveal } from 'ui/primitives/reveal'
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
					<Reveal loading fallback={<AvatarSkeleton />}>
						<Avatar initials={arlene.initials} />
					</Reveal>
					<Stack gap="xs" flex="1">
						<Reveal loading fallback={<HeadingSkeleton level={3} />}>
							<Heading level={3}>{arlene.name}</Heading>
						</Reveal>
						<Reveal loading fallback={<TextSkeleton />}>
							<Text tone="muted">Senior engineer</Text>
						</Reveal>
					</Stack>
				</Flex>
			</CardHeader>
			<CardBody>
				<Reveal loading fallback={<TextSkeleton />}>
					<Text tone="muted">Arlene builds design systems and component libraries.</Text>
				</Reveal>
			</CardBody>
		</Card>
	)
}
