import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { frameOf, wholeImage } from '@/components/crop/cropFrame';
import { ImageCropper } from '@/components/crop/ImageCropper';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { photoCanvas, type PhotoSource } from '@/features/account/photo';

interface PhotoDialogProps {
    source: PhotoSource;
    /** What the transparent parts of the photo take. */
    color: string;
    onClose: () => void;
    onUse: (cut: CanvasImageSource) => void;
}

/** Choosing the part of a photo that the avatar shows. Mounted while open. */
export function PhotoDialog({ source, color, onClose, onUse }: PhotoDialogProps) {
    const { t } = useTranslation();
    const [crop, setCrop] = useState(() => wholeImage(source.pixels));

    return (
        <Dialog
            open
            onClose={onClose}
            title={t('settings.account.photo.crop.title')}
            description={t('settings.account.photo.crop.hint')}
            closeLabel={t('settings.close')}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        {t('settings.account.photo.crop.cancel')}
                    </Button>
                    <Button
                        autoFocus
                        onClick={() => onUse(photoCanvas.cut(source, frameOf(source.pixels, crop, 'cover')))}
                    >
                        {t('settings.account.photo.crop.confirm')}
                    </Button>
                </>
            }
        >
            <ImageCropper circle background={color} source={source} crop={crop} onChange={setCrop} />
        </Dialog>
    );
}
