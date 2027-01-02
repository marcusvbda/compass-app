import { ChevronDown } from 'lucide-react';
import { type ComponentProps, lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { type Filters, type View, views } from '@/features/projects/list/filters';
import type { Counts, Person } from '@/features/projects/list/projects';
import { firstName } from '@/lib/personName';

const PersonMenu = lazy(() =>
    import('@/features/projects/list/PersonMenu').then((loaded) => ({ default: loaded.PersonMenu })),
);

interface PersonFilterProps {
    people: Person[];
    chosen: number;
    onChoose: (person: number) => void;
}

function PersonFilter({ people, chosen, onChoose }: PersonFilterProps) {
    const { t } = useTranslation();
    const [asked, setAsked] = useState(false);
    const person = people.find(({ id }) => id === chosen);
    const name = person && (person.you ? t('board.you') : firstName(person.name));
    const button = (more?: Pick<ComponentProps<'button'>, 'onClick'>) => (
        <Button
            variant="secondary"
            className="list-person"
            data-chosen={chosen !== 0 || undefined}
            aria-label={name && t('projects.filter.chosen', { name })}
            {...more}
        >
            {name ?? t('projects.filter.person')}
            <ChevronDown aria-hidden />
        </Button>
    );

    return asked ? (
        <Suspense fallback={button()}>
            <PersonMenu trigger={button()} people={people} chosen={chosen} onChoose={onChoose} />
        </Suspense>
    ) : (
        button({ onClick: () => setAsked(true) })
    );
}

interface ListFiltersProps {
    asked: Filters;
    onChange: (next: Partial<Filters>) => void;
    counts: Counts;
    /** Nobody when the person sees only what is theirs. */
    people: Person[];
    /** Whether the person plans: who does not has no meetings. */
    plans: boolean;
    phone: boolean;
}

/** Which part of the list is on the screen, and how many there are in each. */
export function ListFilters({ asked, onChange, counts, people, plans, phone }: ListFiltersProps) {
    const { t, i18n } = useTranslation();
    const label = (view: View) => t(phone ? `projects.filter.short.${view}` : `projects.filter.${view}`);

    return (
        <div className="list-filters">
            <fieldset className="list-views">
                <legend className="sr-only">{t('projects.filter.label')}</legend>
                {views
                    .filter((view) => view !== 'planning' || plans)
                    .map((view) => (
                        <label key={view}>
                            <input
                                type="radio"
                                name="view"
                                className="sr-only"
                                checked={asked.view === view}
                                onChange={() => onChange({ view })}
                            />
                            {label(view)} <b>{counts[view].toLocaleString(i18n.language)}</b>
                        </label>
                    ))}
            </fieldset>
            {people.length > 0 && (
                <PersonFilter people={people} chosen={asked.person} onChoose={(person) => onChange({ person })} />
            )}
        </div>
    );
}
