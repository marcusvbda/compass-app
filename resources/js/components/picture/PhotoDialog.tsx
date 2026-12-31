import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { frameOf, wholeImage } from '@/components/crop/cropFrame';
import { ImageCropper } from '@/components/crop/ImageCropper';
import { photoCanvas, type PhotoSource } from '@/components/picture/photo';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';

export interface CropText {
    title: string;
    hint: string;
    confirm: string;
    cancel: string;
}

interface PhotoDialogProps {
    source: PhotoSource;
    /** What the transparent parts of the image take. */
    color: string;
    text: CropText;
    onClose: () => void;
    onUse: (cut: CanvasImageSource) => void;
}

/** Choosing the part of an image that the circle shows. Mounted while open. */
export function PhotoDialog({ source, color, text, onClose, onUse }: PhotoDialogProps) {
    const { t } = useTranslation();
    const [crop, setCrop] = useState(() => wholeImage(source.pixels));

    return (
        <Dialog
            open
            onClose={onClose}
            title={text.title}
            description={text.hint}
            closeLabel={t('settings.close')}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        {text.cancel}
                    </Button>
                    <Button
                        autoFocus
                        onClick={() => onUse(photoCanvas.cut(source, frameOf(source.pixels, crop, 'cover')))}
                    >
                        {text.confirm}
                    </Button>
                </>
            }
        >
            <ImageCropper circle background={color} source={source} crop={crop} onChange={setCrop} />
        </Dialog>
    );
}
