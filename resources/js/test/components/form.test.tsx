import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Checkbox } from '@/components/ui/Checkbox';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';

describe('FormField', () => {
    it('ties the label, hint, and error to its control', () => {
        render(
            <FormField label="Email" hint="Work address" error="Enter your email.">
                <Input />
            </FormField>,
        );
        const input = screen.getByLabelText('Email');

        expect(input).toHaveAccessibleDescription('Work address Enter your email.');
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(screen.getByRole('alert')).toHaveTextContent('Enter your email.');
    });

    it('marks nothing as invalid without an error', () => {
        render(
            <FormField label="Email">
                <Input />
            </FormField>,
        );

        expect(screen.getByLabelText('Email')).not.toHaveAttribute('aria-invalid');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('forwards a reference to the input', () => {
        const ref = createRef<HTMLInputElement>();
        render(<Input ref={ref} aria-label="Email" />);

        expect(ref.current).toBe(screen.getByLabelText('Email'));
    });
});

describe('PasswordInput', () => {
    it('reveals the value and keeps it, inside its field', async () => {
        const user = userEvent.setup();
        render(
            <FormField label="Password">
                <PasswordInput showLabel="Show password" hideLabel="Hide password" />
            </FormField>,
        );
        const input = screen.getByLabelText('Password');
        await user.type(input, 'secret value');

        await user.click(screen.getByRole('button', { name: 'Show password' }));

        expect(input).toHaveAttribute('type', 'text');
        expect(input).toHaveValue('secret value');
        expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true');
    });
});

describe('Checkbox', () => {
    it('toggles from its label and from the keyboard', async () => {
        const onCheckedChange = vi.fn();
        const user = userEvent.setup();
        render(<Checkbox label="Keep me signed in" onCheckedChange={onCheckedChange} />);
        const checkbox = screen.getByRole('checkbox', { name: 'Keep me signed in' });

        await user.click(screen.getByText('Keep me signed in'));
        expect(checkbox).toBeChecked();

        checkbox.focus();
        await user.keyboard(' ');
        expect(checkbox).not.toBeChecked();
        expect(onCheckedChange).toHaveBeenCalledTimes(2);
    });
});
