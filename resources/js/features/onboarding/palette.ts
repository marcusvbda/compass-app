import { defaultAccent } from '@/lib/accent';

const orange = { id: 'orange', value: defaultAccent } as const;
const green = { id: 'green', value: '#17b765' } as const;
const blue = { id: 'blue', value: '#2380f5' } as const;
const purple = { id: 'purple', value: '#8a3df0' } as const;

/** The ready choices for a workspace's accent. Any other color is picked freely. */
export const workspaceColors = [orange, purple, blue, green, { id: 'pink', value: '#f0479b' }] as const;

export const maestroColors = [
    orange,
    { id: 'red', value: '#f0322b' },
    { id: 'yellow', value: '#ffc21a' },
    green,
    blue,
    purple,
] as const;
