import { Upload } from 'lucide-react';
import { type DragEvent, type ReactNode, useState } from 'react';
import { cn } from '@/lib/cn';

interface FileDropProps {
    /** What the button that opens the file picker says. */
    label: string;
    accept: string;
    title: ReactNode;
    hint: ReactNode;
    invalid?: boolean;
    'aria-describedby'?: string;
    onFile: (file: File) => void;
}

/** Choosing one file, by the picker or by dropping it. */
export function FileDrop({ label, accept, title, hint, invalid, onFile, ...props }: FileDropProps) {
    const [over, setOver] = useState(false);
    const hover = (event: DragEvent, next: boolean) => {
        event.preventDefault();
        setOver(next);
    };

    return (
        <div
            onDragEnter={(event) => hover(event, true)}
            onDragOver={(event) => hover(event, true)}
            onDragLeave={(event) => hover(event, false)}
            onDrop={(event) => {
                hover(event, false);
                const file = event.dataTransfer.files[0];
                if (file) {
                    onFile(file);
                }
            }}
            className={cn(
                'ui-file-drop flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-control-border bg-field/60 p-3 transition-colors hover:border-control-border-hover',
                over && 'border-brand bg-brand/5',
                invalid && 'border-danger',
            )}
        >
            <span aria-hidden className="grid size-12 place-items-center rounded-xl border border-line text-muted">
                <Upload className="size-5" />
            </span>
            <span className="min-w-0 flex-1 text-sm">
                <span className="block">{title}</span>
                <span className="block text-xs text-muted">{hint}</span>
            </span>
            <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-control-border bg-panel px-4 text-sm font-medium hover:border-control-border-hover has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-brand">
                {label}
                <input
                    type="file"
                    accept={accept}
                    aria-invalid={invalid || undefined}
                    aria-describedby={props['aria-describedby']}
                    className="sr-only"
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        // So that choosing the same file again is noticed.
                        event.target.value = '';
                        if (file) {
                            onFile(file);
                        }
                    }}
                />
            </label>
        </div>
    );
}
