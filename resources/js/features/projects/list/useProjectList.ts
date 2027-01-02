import { router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { type Filters, queryOf } from '@/features/projects/list/filters';
import type { ProjectPage } from '@/features/projects/list/projects';
import { useCatchUp, usePrivateEvent } from '@/lib/realtime';

/** How long the person stops typing before the search goes. */
const pause = 250;

interface Options {
    projects: ProjectPage;
    filters: Filters;
    /** Where the person hears that the projects changed. */
    channel: string;
}

/**
 * What the list asks of the server: another search or filter, which takes its
 * place, the next page, which goes at its end, and the same again when something
 * changed. The address always says what is on the screen.
 */
export function useProjectList({ projects, filters, channel }: Options) {
    // What was asked, ahead of what the list shows until the answer arrives.
    const [asked, setAsked] = useState(filters);
    const [searching, setSearching] = useState(false);
    const [failed, setFailed] = useState(false);
    const [more, setMore] = useState<'idle' | 'loading' | 'failed'>('idle');
    const typing = useRef<number | undefined>(undefined);
    useEffect(() => () => window.clearTimeout(typing.current), []);

    const send = (next: Filters) => {
        window.clearTimeout(typing.current);
        // A page of the list that is about to go must not land in the next one.
        router.cancelAll({ sync: false, prefetch: false });
        const fail = () => {
            setFailed(true);

            return false;
        };
        router.get('/projects', queryOf(next), {
            only: ['projects', 'counts', 'filters'],
            reset: ['projects'],
            preserveState: true,
            preserveScroll: true,
            // Back leaves the list instead of undoing the search letter by letter.
            replace: true,
            showProgress: false,
            onStart: () => {
                setSearching(true);
                setFailed(false);
            },
            onHttpException: fail,
            onNetworkError: fail,
            // One that took the place of this is still searching.
            onFinish: (visit) => setSearching(visit.cancelled || visit.interrupted),
        });
    };

    const change = (next: Partial<Filters>) => {
        const wanted = { ...asked, ...next };
        setAsked(wanted);
        send(wanted);
    };

    const type = (search: string) => {
        const wanted = { ...asked, search };
        setAsked(wanted);
        window.clearTimeout(typing.current);
        typing.current = window.setTimeout(() => send(wanted), pause);
    };

    const loadMore = () => {
        const fail = () => {
            setMore('failed');

            return false;
        };
        router.reload({
            only: ['projects'],
            data: { cursor: projects.next_cursor },
            // The address stays the one of the whole list.
            preserveUrl: true,
            onStart: () => setMore('loading'),
            onSuccess: () => setMore('idle'),
            onCancel: () => setMore('idle'),
            onHttpException: fail,
            onNetworkError: fail,
        });
    };

    const refresh = () => {
        // The answer to a search is newer than this would be.
        if (!searching) {
            router.reload({
                only: ['projects', 'counts', 'people', 'today'],
                reset: ['projects'],
                // As much as there is, so that the scroll stays where it is.
                data: { loaded: projects.data.length },
                preserveUrl: true,
            });
        }
    };
    usePrivateEvent(channel, 'ProjectsChanged', refresh);
    useCatchUp(channel, refresh);

    return { asked, change, type, searching, failed, retry: () => send(asked), more, loadMore };
}
