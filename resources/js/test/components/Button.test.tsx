import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '@/components/ui/Button';

describe('Button', () => {
    it('answers to clicks, Enter, and Space', async () => {
        const onClick = vi.fn();
        const user = userEvent.setup();
        render(<Button onClick={onClick}>Save</Button>);

        await user.click(screen.getByRole('button', { name: 'Save' }));
        await user.keyboard('{Enter}');
        await user.keyboard(' ');

        expect(onClick).toHaveBeenCalledTimes(3);
    });

    it('blocks clicks and keeps its label while loading', async () => {
        const onClick = vi.fn();
        render(
            <Button loading onClick={onClick}>
                Save
            </Button>,
        );
        const button = screen.getByRole('button', { name: 'Save' });

        await userEvent.click(button);

        expect(onClick).not.toHaveBeenCalled();
        expect(button).toBeDisabled();
        expect(button).toHaveAttribute('aria-busy', 'true');
    });

    it('does not submit a form unless asked to', () => {
        render(<Button>Cancel</Button>);

        expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
    });
});
