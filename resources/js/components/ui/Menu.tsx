import { MenuItem as SdkMenuItem, MenuItemIndicator, MenuRadioGroup, MenuRadioItem } from '@ui-sdk/react/menu';
import { Check } from 'lucide-react';
import { type CSSProperties, type ReactElement, type ReactNode, useId } from 'react';
import {
    GlassDropdownMenu,
    GlassDropdownMenuContent,
    GlassDropdownMenuSeparator,
    GlassDropdownMenuTrigger,
} from '@/components/liquid-glass/glass-dropdown-menu';
import { type AnchorProps, Anchor } from '@/components/ui/GlassAnchor';
import { cn } from '@/lib/cn';

const itemStyles =
    'h-auto! min-h-11 w-full gap-3 rounded-2xl px-3 py-2 text-left text-sm whitespace-normal! text-text data-highlighted:text-light';

interface MenuProps {
    /** The button that opens it. */
    trigger: ReactElement<AnchorProps>;
    label: string;
    children: ReactNode;
    align?: 'start' | 'center' | 'end';
    /** Its button was pressed before the menu had arrived. */
    defaultOpen?: boolean;
}

/** A list of actions or choices that opens from a button. */
export function Menu({ trigger, label, children, align = 'start', defaultOpen = false }: MenuProps) {
    // The menu takes its trigger's name, so what it says at the top is its description.
    const description = useId();

    return (
        <GlassDropdownMenu tempo="quick" defaultOpen={defaultOpen}>
            <GlassDropdownMenuTrigger asChild>
                <Anchor trigger={trigger} />
            </GlassDropdownMenuTrigger>
            <GlassDropdownMenuContent
                aria-describedby={description}
                align={align}
                collisionPadding={16}
                className="z-50 w-72 max-w-[calc(100vw-2rem)]"
            >
                <p id={description} aria-hidden className="px-3 pt-2 pb-1.5 text-xs text-muted">
                    {label}
                </p>
                {children}
            </GlassDropdownMenuContent>
        </GlassDropdownMenu>
    );
}

/** A place in the menu's arrival, which the list gives each of its children. */
interface Placed {
    style?: CSSProperties;
}

interface MenuChoicesProps extends Placed {
    value: string;
    onChange: (value: string) => void;
    children: ReactNode;
}

/** Choices of which one is in use. */
export function MenuChoices({ value, onChange, children, style }: MenuChoicesProps) {
    return (
        <MenuRadioGroup value={value} onValueChange={onChange} style={style}>
            {children}
        </MenuRadioGroup>
    );
}

export function MenuChoice({ value, children }: { value: string; children: ReactNode }) {
    return (
        <MenuRadioItem
            value={value}
            closeOnSelect
            data-glass-item=""
            className={cn(
                'relative flex cursor-pointer items-center font-medium outline-none select-none data-highlighted:bg-current/10',
                itemStyles,
            )}
        >
            {children}
            <MenuItemIndicator className="ml-auto shrink-0">
                <Check aria-hidden className="size-4 text-brand" />
            </MenuItemIndicator>
        </MenuRadioItem>
    );
}

interface MenuItemProps extends Placed {
    /** A link or a button, which takes the look of the menu. */
    children: ReactElement;
    onSelect?: () => void;
}

/** An action of the menu. */
export function MenuItem({ children, onSelect, style }: MenuItemProps) {
    return (
        <SdkMenuItem
            render={children}
            onSelect={onSelect}
            className={cn(
                'relative flex cursor-pointer items-center font-medium outline-none select-none data-highlighted:bg-current/10 [&_svg]:size-4 [&_svg]:shrink-0',
                itemStyles,
            )}
            style={style}
        />
    );
}

export function MenuSeparator({ style }: Placed) {
    return <GlassDropdownMenuSeparator style={style} />;
}
