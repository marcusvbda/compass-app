package migrations

import "go.laravel.com/db"

var All = []db.Migration{
	{Name: "0001_01_01_000000_create_users_table", Run: createUsersTable},
	{Name: "0001_01_01_000001_create_sessions_table", Run: createSessionsTable},
	{Name: "0001_01_01_000002_create_cache_table", Run: createCacheTable},
	{Name: "0001_01_01_000003_create_jobs_table", Run: createJobsTable},
	{Name: "2026_12_30_000000_create_workspaces_table", Run: createWorkspacesTable},
	{Name: "2026_12_30_000001_create_workspace_members_table", Run: createWorkspaceMembersTable},
	{Name: "2026_12_30_000002_create_email_verification_tokens_table", Run: createEmailVerificationTokensTable},
	{Name: "2026_12_30_000003_create_audit_events_table", Run: createAuditEventsTable},
	{Name: "2026_12_31_000000_create_maestros_table", Run: createMaestrosTable},
	{Name: "2026_12_31_000001_create_workspace_invitations_table", Run: createWorkspaceInvitationsTable},
	{Name: "2026_12_31_000002_create_kanban_default_columns_table", Run: createKanbanDefaultColumnsTable},
	{Name: "2027_01_02_000000_create_ai_usage_table", Run: createAIUsageTable},
	{Name: "2027_01_02_000001_create_meetings_tables", Run: createMeetingsTables},
	{Name: "2027_01_02_000002_create_meeting_plans_table", Run: createMeetingPlansTable},
	{Name: "2027_01_02_000003_create_projects_tables", Run: createProjectsTables},
}
