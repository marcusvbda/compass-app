import { useState } from 'react';
import { photoCanvas } from '@/components/picture/photo';

/** An image being edited: undefined keeps the saved one, null removes it, and a data URL replaces it. */
export type PictureDraft = string | null | undefined;

/** The image of a circle being edited. `color` shows where the image is transparent. */
export function usePicture(
    saved: string | null,
    draft: PictureDraft,
    color: string,
    onDraft: (draft: PictureDraft) => void,
) {
    // The cut of an image not saved yet, to paint it again over another color.
    const [cut, setCut] = useState<CanvasImageSource | null>(null);

    return {
        url: draft === undefined ? saved : draft,
        color,
        choose: (next: CanvasImageSource) => {
            setCut(next);
            onDraft(photoCanvas.paint(next, color));
        },
        // With none saved, there is only the draft to drop.
        remove: () => onDraft(saved ? null : undefined),
        repaint: (next: string) => {
            if (cut && typeof draft === 'string') {
                onDraft(photoCanvas.paint(cut, next));
            }
        },
    };
}

export type Picture = ReturnType<typeof usePicture>;
