import { MotionGlobalConfig } from 'motion/react'

// jsdom has no animation engine for Motion, so each animation ends at once.
MotionGlobalConfig.skipAnimations = true
