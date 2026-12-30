export interface SharedProps {
    appName: string;
    auth: { user: { id: number; name: string } | null };
    /** `accentColor` themes the signed-in application. Nothing stores it yet, so it is absent. */
    workspace: { id: number; name: string; role: string; accentColor?: string | null } | null;
}
