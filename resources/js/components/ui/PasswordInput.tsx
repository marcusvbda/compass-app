import { Eye, EyeOff } from 'lucide-react';
import { type ComponentProps, useState } from 'react';
import { Input } from '@/components/ui/Input';
import { cn } from '@/lib/cn';

type PasswordInputProps = Omit<ComponentProps<'input'>, 'type'> & {
    showLabel: string;
    hideLabel: string;
};

export function PasswordInput({ showLabel, hideLabel, className, disabled, ...props }: PasswordInputProps) {
    const [visible, setVisible] = useState(false);
    const Icon = visible ? EyeOff : Eye;

    return (
        <div className="relative">
            <Input
                {...props}
                disabled={disabled}
                type={visible ? 'text' : 'password'}
                data-trailing=""
                className={cn('pr-12', className)}
            />
            <button
                type="button"
                disabled={disabled}
                aria-label={visible ? hideLabel : showLabel}
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
                className="ui-reveal absolute inset-y-0 right-0.5 grid w-11 cursor-pointer place-items-center text-muted hover:text-light disabled:cursor-default"
            >
                <Icon aria-hidden className="size-5" strokeWidth={1.7} />
            </button>
        </div>
    );
}
