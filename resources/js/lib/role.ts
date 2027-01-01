/** What someone may do in a workspace, as the server names it. */
export type WorkspaceRole = 'owner' | 'admin' | 'operator';

/** Whether the role runs the workspace: its settings, its maestro, and its team. */
export const manages = (role: string | undefined) => role === 'owner' || role === 'admin';
