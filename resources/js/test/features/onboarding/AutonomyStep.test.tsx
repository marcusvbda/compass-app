import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AutonomyStep } from '@/features/onboarding/AutonomyStep';
import { autonomyLevels } from '@/features/onboarding/schemas';
import { stubBrowser } from '../../support/dom';

describe('AutonomyStep', () => {
    it.each(autonomyLevels.map((level, index) => [level, index + 1]))(
        'lists every ability at %s, and marks %i as done alone',
        (level, allowed) => {
            stubBrowser();
            render(<AutonomyStep id="autonomy" value={level} name="Tom" onChange={() => {}} onSubmit={() => {}} />);

            const items = within(screen.getByRole('list', { name: 'O que o Tom faz sozinho' })).getAllByRole(
                'listitem',
            );
            expect(items).toHaveLength(5);
            expect(items.map((item) => item.getAttribute('aria-disabled') !== 'true')).toEqual(
                items.map((_, index) => index < allowed),
            );
            expect(items.filter((item) => item.textContent.includes('Precisa do seu ok.'))).toHaveLength(5 - allowed);
        },
    );
});
