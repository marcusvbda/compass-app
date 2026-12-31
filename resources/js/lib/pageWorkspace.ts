/** The workspace of the page on screen, which another tab may have left behind. */
let current: number | undefined;

export const pageWorkspace = () => current;

export function providePageWorkspace(id: number | undefined) {
    current = id;
}
