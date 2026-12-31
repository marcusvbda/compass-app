/** A workspace the signed-in person belongs to. */
export interface WorkspaceAccess {
    id: number;
    name: string;
    role: string;
    /** Themes the signed-in application. */
    accentColor?: string | null;
}

export interface SharedProps {
    appName: string;
    auth: { user: { id: number; name: string } | null };
    /** The one in use. */
    workspace: WorkspaceAccess | null;
    /** Every one they can enter, the one in use included. */
    workspaces: WorkspaceAccess[];
    canCreateWorkspace: boolean;
}
