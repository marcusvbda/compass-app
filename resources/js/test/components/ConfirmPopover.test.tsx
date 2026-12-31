import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '@/components/ui/Button';
import { ConfirmPopover } from '@/components/ui/ConfirmPopover';
import { ApiError } from '@/lib/http';
import { stubBrowser } from '../support/dom';

beforeEach(() => stubBrowser());

const onConfirm = vi.fn<() => Promise<unknown>>();
const onOpen = vi.fn();

function Asking({ pending = false, error = null }: { pending?: boolean; error?: ApiError | null }) {
    return (
        <ConfirmPopover
            trigger={<Button>Remove</Button>}
            title="Remove Bia?"
            description="She loses her place."
            confirmLabel="Yes, remove"
            cancelLabel="Keep"
            tone="danger"
            pending={pending}
            error={error}
            onConfirm={onConfirm}
            onOpen={onOpen}
        />
    );
}

const trigger = () => screen.getByRole('button', { name: 'Remove' });
const popover = () => screen.queryByRole('dialog', { name: 'Remove Bia?' });

async function open(user: ReturnType<typeof userEvent.setup>) {
    // Its glass comes in a file of its own.
    await waitFor(() => expect(trigger()).toHaveAttribute('aria-haspopup'));
    await user.click(trigger());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Keep' })).toHaveFocus());
}

beforeEach(() => {
    onConfirm.mockReset().mockResolvedValue(undefined);
    onOpen.mockReset();
});

describe('ConfirmPopover', () => {
    it('asks with the safe choice in focus, and cancelling runs nothing', async () => {
        const user = userEvent.setup();
        render(<Asking />);
        expect(popover()).not.toBeInTheDocument();

        await open(user);
        expect(popover()).toHaveAccessibleDescription('She loses her place.');
        expect(onOpen).toHaveBeenCalledTimes(1);
        await user.click(screen.getByRole('button', { name: 'Keep' }));

        await waitFor(() => expect(popover()).not.toBeInTheDocument());
        expect(trigger()).toHaveFocus();
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it('closes on Escape and on a press outside', async () => {
        const user = userEvent.setup();
        render(
            <>
                <Asking />
                <p>elsewhere</p>
            </>,
        );

        await open(user);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(popover()).not.toBeInTheDocument());

        await open(user);
        await user.click(screen.getByText('elsewhere'));
        await waitFor(() => expect(popover()).not.toBeInTheDocument());
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it('closes once the action succeeds', async () => {
        const user = userEvent.setup();
        render(<Asking />);

        await open(user);
        await user.click(screen.getByRole('button', { name: 'Yes, remove' }));

        expect(onConfirm).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(popover()).not.toBeInTheDocument());
    });

    it('stays, blocked, while the action runs', async () => {
        const user = userEvent.setup();
        const { rerender } = render(<Asking />);
        await open(user);

        rerender(<Asking pending />);
        const confirm = screen.getByRole('button', { name: 'Yes, remove' });
        expect(confirm).toBeDisabled();
        expect(confirm).toHaveAttribute('aria-busy', 'true');
        expect(screen.getByRole('button', { name: 'Keep' })).toBeDisabled();

        await act(async () => {
            await user.keyboard('{Escape}');
        });
        expect(popover()).toBeInTheDocument();
    });

    it('stays open with the reason when the action fails', async () => {
        const user = userEvent.setup();
        onConfirm.mockRejectedValue(new Error('refused'));
        const { rerender } = render(<Asking />);
        await open(user);

        await user.click(screen.getByRole('button', { name: 'Yes, remove' }));
        rerender(<Asking error={new ApiError({ kind: 'unexpected' })} />);

        expect(popover()).toBeInTheDocument();
        expect(screen.getByRole('alert')).toBeInTheDocument();
    });
});
