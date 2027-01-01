import type { SyntheticEvent } from 'react';
import { type AdministratorDuties, AdministratorDutiesFields } from '@/features/team/DutiesFields';

interface YouStepProps {
    id: string;
    values: AdministratorDuties;
    errors: Partial<Record<string, string>>;
    maestroName: string;
    onChange: <Field extends keyof AdministratorDuties>(field: Field, value: AdministratorDuties[Field]) => void;
    onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

/** What the owner does in the operation. Asked before the team, so that working alone is complete too. */
export function YouStep({ id, onSubmit, ...fields }: YouStepProps) {
    return (
        <form id={id} noValidate onSubmit={onSubmit}>
            <AdministratorDutiesFields {...fields} />
        </form>
    );
}
