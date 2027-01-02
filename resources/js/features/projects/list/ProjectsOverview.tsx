import { Search } from 'lucide-react';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { type Filters, hasControls } from '@/features/projects/list/filters';
import { ListFilters } from '@/features/projects/list/ListFilters';
import { ListSearch } from '@/features/projects/list/ListSearch';
import { NextGoal } from '@/features/projects/list/NextGoal';
import { ProjectRows } from '@/features/projects/list/ProjectRows';
import type { Counts, Person, ProjectPage } from '@/features/projects/list/projects';
import { useProjectList } from '@/features/projects/list/useProjectList';
import type { Day } from '@/lib/day';
import { useMediaQuery } from '@/lib/useMediaQuery';

export interface ProjectsOverviewProps {
    projects: ProjectPage;
    counts: Counts;
    people: Person[];
    /** What the list on the screen was asked for. */
    filters: Filters;
    today: Day;
    /** Whether the person runs the workspace. */
    manages: boolean;
    /** Where the person hears that the projects changed. */
    channel: string;
    /** Whether the server can turn speech into text. */
    dictation: boolean;
}

/** The projects there are: what happens in each one now, and the way it has to its delivery. */
export function ProjectsOverview({
    projects,
    counts,
    people,
    filters,
    today,
    manages,
    channel,
    dictation,
}: ProjectsOverviewProps) {
    const { t, i18n } = useTranslation();
    const phone = useMediaQuery('(max-width: 767px)');
    const list = useProjectList({ projects, filters, channel });
    const [searchOpen, setSearchOpen] = useState(filters.search !== '');
    const [arriving, setArriving] = useState(projects.data.length > 0);
    const opener = useRef<HTMLButtonElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const controls = hasControls(counts.total, filters);
    const inTitle = phone && searchOpen;
    const some = projects.data.length > 0;

    const change = (next: Partial<Filters>) => {
        setArriving(false);
        list.change(next);
    };
    const clearSearch = () => {
        if (list.asked.search) {
            change({ search: '' });
        }
        // What was pressed goes away with the search.
        input.current?.focus();
    };
    const closeSearch = () => {
        clearSearch();
        if (phone) {
            flushSync(() => setSearchOpen(false));
            opener.current?.focus();
        }
    };
    const search = controls && (
        <ListSearch
            input={input}
            text={list.asked.search}
            onType={(text) => {
                setArriving(false);
                list.type(text);
            }}
            onClear={closeSearch}
            searching={list.searching}
            focused={inTitle}
        />
    );

    // What the list on the screen answers, which is not yet what is being typed.
    const found = filters.search && (
        <>
            {t(some ? 'projects.search.found' : 'projects.search.none', {
                count: counts[filters.view],
                number: counts[filters.view].toLocaleString(i18n.language),
                total: counts.total.toLocaleString(i18n.language),
                text: filters.search,
            })}{' '}
            <Button variant="ghost" onClick={clearSearch}>
                {t('projects.search.clear')}
            </Button>
        </>
    );
    const nothing = !some && !filters.search && (
        <>
            {t(
                filters.person
                    ? 'projects.none.person'
                    : filters.view === 'planning'
                      ? 'projects.none.planning'
                      : 'projects.none.yours',
            )}{' '}
            <Button variant="ghost" onClick={() => change({ view: 'all', person: 0 })}>
                {t('projects.none.showAll')}
            </Button>
        </>
    );
    const answer = (
        <p role="status" className="list-answer">
            {found || nothing}
        </p>
    );

    return (
        <main className="overview" data-controls={controls || undefined}>
            <header className="overview-head">
                <h1 className={inTitle ? 'sr-only' : undefined}>{t(manages ? 'nav.projects' : 'projects.yours')}</h1>
                {controls && (
                    <ListFilters
                        asked={list.asked}
                        onChange={change}
                        counts={counts}
                        people={people}
                        plans={manages}
                        phone={phone}
                    />
                )}
                {phone && controls && !searchOpen ? (
                    <Button
                        ref={opener}
                        variant="secondary"
                        size="icon"
                        className="list-search-open"
                        aria-label={t('projects.search.label')}
                        onClick={() => setSearchOpen(true)}
                    >
                        <Search aria-hidden />
                    </Button>
                ) : (
                    search
                )}
            </header>
            {phone && answer}
            {list.failed && (
                <p role="alert" className="project-failure">
                    {t('projects.search.failed')}
                    <Button variant="secondary" onClick={list.retry}>
                        {t('projects.more.retry')}
                    </Button>
                </p>
            )}
            {some && (
                <ProjectRows
                    projects={projects}
                    counts={counts}
                    today={today}
                    phone={phone}
                    alone={!manages}
                    plain={phone && filters.search !== ''}
                    more={list.more}
                    onMore={list.loadMore}
                    arriving={arriving}
                    onArrived={() => setArriving(false)}
                    onAllYours={filters.view === 'all' ? () => change({ view: 'yours' }) : undefined}
                />
            )}
            {!phone && answer}
            {manages && <NextGoal dictation={dictation} />}
        </main>
    );
}
