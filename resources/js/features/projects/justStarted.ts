/**
 * The project that was approved a moment ago, on its way to being opened for the
 * first time. It lives only until that page takes it: opened again, a project is
 * like any other.
 */
let started = 0;

export const noteStart = (project: number) => {
    started = project;
};

export const isJustStarted = (project: number) => started === project;

export const forgetStart = () => {
    started = 0;
};
