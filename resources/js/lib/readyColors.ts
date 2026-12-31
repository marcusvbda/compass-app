import { defaultAccent } from '@/lib/accent';

/**
 * The ready colors the person picks from: a workspace's accent, an avatar and a
 * column. Any other color is picked freely. Their names are `onboarding.colors.*`.
 */
export const readyColors = [
    { id: 'orange', value: defaultAccent },
    { id: 'purple', value: '#8a3df0' },
    { id: 'blue', value: '#2380f5' },
    { id: 'green', value: '#17b765' },
    { id: 'pink', value: '#f0479b' },
] as const;
