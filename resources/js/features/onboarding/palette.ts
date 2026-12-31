import { artworkEyeColor, defaultEyeColor } from '@/lib/accent';
import { readyColors } from '@/lib/readyColors';

const blue = readyColors.find((color) => color.id === 'blue')!;

export const eyeColors = [
    { id: 'brown', value: artworkEyeColor },
    { id: 'honey', value: '#b07a1f' },
    { id: 'green', value: defaultEyeColor },
    blue,
    { id: 'gray', value: '#7d8894' },
] as const;
