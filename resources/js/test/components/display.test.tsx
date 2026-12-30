import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppLogo } from '@/components/brand/AppLogo';
import { Alert } from '@/components/ui/Alert';
import { Card } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';
import { TextLink } from '@/components/ui/TextLink';

describe('AppLogo', () => {
    it.each(['abc', 'a name with twenty c'])('renders %s with one accessible name and its dot after it', (name) => {
        render(<AppLogo name={name} />);
        const logo = screen.getByRole('img', { name });

        expect(logo).toHaveTextContent(name);
        expect(logo.lastElementChild).toBe(screen.getByTestId('logo-dot'));
        expect(screen.getByTestId('logo-dot')).toHaveAttribute('aria-hidden', 'true');
    });
});

describe('Card', () => {
    it('names its region after its heading', () => {
        render(<Card title="Welcome back" headingLevel={1} />);

        expect(screen.getByRole('region', { name: 'Welcome back' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Welcome back');
    });
});

describe('Alert', () => {
    it('interrupts only for errors', () => {
        render(
            <>
                <Alert variant="error">Failed</Alert>
                <Alert variant="success">Saved</Alert>
            </>,
        );

        expect(screen.getByRole('alert')).toHaveTextContent('Failed');
        expect(screen.getByRole('status')).toHaveTextContent('Saved');
    });
});

describe('Spinner', () => {
    it('is announced only when it has a label', () => {
        const { rerender } = render(<Spinner />);
        expect(screen.queryByRole('status')).not.toBeInTheDocument();

        rerender(<Spinner label="Loading" />);
        expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    });
});

describe('TextLink', () => {
    it('is a real anchor', () => {
        render(<TextLink href="/register">Create account</TextLink>);

        expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute('href', '/register');
    });
});
