import { Check } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import type { ReactNode } from 'react';

const itemStyles =
    'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-text outline-none data-highlighted:bg-control-border/25 data-highlighted:text-light';

interface MenuProps {
    /** The button that opens it. */
    trigger: ReactNode;
    label: string;
    children: ReactNode;
}

/** A list of actions or choices that opens from a button. */
export function Menu({ trigger, label, children }: MenuProps) {
    return (
        // Not modal: that hides the page from assistive technology while its controls can still take the focus.
        <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align="start"
                    sideOffset={6}
                    collisionPadding={16}
                    className="ui-menu z-50 max-h-(--radix-dropdown-menu-content-available-height) w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-control-border/60 bg-panel-raised p-1.5 shadow-2xl shadow-shade/55"
                >
                    <DropdownMenu.Label className="px-3 pt-2 pb-1.5 text-xs text-muted">{label}</DropdownMenu.Label>
                    {children}
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}

interface MenuChoicesProps {
    value: string;
    onChange: (value: string) => void;
    children: ReactNode;
}

/** Choices of which one is in use. */
export function MenuChoices({ value, onChange, children }: MenuChoicesProps) {
    return (
        <DropdownMenu.RadioGroup value={value} onValueChange={onChange}>
            {children}
        </DropdownMenu.RadioGroup>
    );
}

export function MenuChoice({ value, children }: { value: string; children: ReactNode }) {
    return (
        <DropdownMenu.RadioItem value={value} className={itemStyles}>
            {children}
            <DropdownMenu.ItemIndicator className="ml-auto shrink-0">
                <Check aria-hidden className="size-4 text-brand" />
            </DropdownMenu.ItemIndicator>
        </DropdownMenu.RadioItem>
    );
}

/** An action, such as a link, that takes the look of the menu. */
export function MenuItem({ children }: { children: ReactNode }) {
    return (
        <DropdownMenu.Item asChild className={itemStyles}>
            {children}
        </DropdownMenu.Item>
    );
}

export function MenuSeparator() {
    return <DropdownMenu.Separator className="mx-2 my-1.5 h-px bg-line" />;
}
