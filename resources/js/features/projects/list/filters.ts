/** What was asked of the list, as `portfolio.Filters` sends it back. */
export interface Filters {
    search: string;
    view: View;
    /** A member of the workspace, or 0. */
    person: number;
}

export const views = ['all', 'yours', 'planning'] as const;
export type View = (typeof views)[number];

/** The longest search. The server's is `portfolio.MaxSearch`. */
export const maxSearch = 80;

/** From how many projects on there is something to search and filter. */
const enoughToFilter = 6;

const isFiltered = ({ search, view, person }: Filters) => search !== '' || view !== 'all' || person !== 0;

export const hasControls = (total: number, filters: Filters) => total >= enoughToFilter || isFiltered(filters);

/** The query of the address, with only what was asked. */
export function queryOf({ search, view, person }: Filters) {
    const text = search.trim();

    return {
        ...(text && { search: text }),
        ...(view !== 'all' && { view }),
        ...(person !== 0 && { person }),
    };
}
