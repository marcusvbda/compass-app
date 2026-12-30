export interface SharedProps {
    appName: string;
    auth: { user: { id: number; name: string } | null };
    workspace: { id: number; name: string; role: string } | null;
}
