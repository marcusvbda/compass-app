package feature_test

import (
	"testing"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/database/factories"
	"app/models"
	"app/tests"
	"app/workspaces"
)

// withOperationalRoutes adds routes guarded like future operational ones, which
// do not exist yet.
var withOperationalRoutes = laraveltest.OptionFunc(func(_ testing.TB, options *laravel.Options) {
	declared := options.Routes.Web
	current := func(r *web.Request) *web.Response {
		return web.JSON(map[string]any{"workspace_id": workspaces.Current(r.Context()).WorkspaceID})
	}
	options.Routes.Web = func(route *routing.Router, cfg *config.Config) {
		route.Middleware(auth.Authenticate{}, workspaces.Require{}).Get("/test/member", current)
		route.Middleware(auth.Authenticate{}, workspaces.RequireRole{Roles: []models.Role{models.RoleOwner}}).
			Get("/test/owner", current)
		declared(route, cfg)
	}
})

// member makes a user with role in a new workspace, or in workspace when given.
func member(t *testing.T, client *laraveltest.Client, role models.Role, workspace ...models.Workspace) (models.User, models.Workspace) {
	t.Helper()
	user := account(t, client)
	var target models.Workspace
	if len(workspace) > 0 {
		target = workspace[0]
	} else {
		target = client.Create(factories.Workspace)
	}
	join(t, client, user, role, target)

	return user, target
}

// join adds user to workspace with role.
func join(t *testing.T, client *laraveltest.Client, user models.User, role models.Role, workspace models.Workspace) {
	t.Helper()
	err := model.Create(client.Context(), &models.WorkspaceMember{
		WorkspaceID: workspace.ID, UserID: user.ID, Role: role, ParticipatesInOperation: true,
	})
	if err != nil {
		t.Fatal(err)
	}
}

func TestAUserCannotChooseAnotherWorkspace(t *testing.T) {
	client := tests.New(t, withOperationalRoutes)
	ana, own := member(t, client, models.RoleOwner)
	bob, other := member(t, client, models.RoleOwner)
	signedIn := client.ActingAs(&ana).WithSession(map[string]any{workspaces.SessionKey: other.ID})

	signedIn.GetJSON("/test/member").AssertOK().AssertJSONPath("workspace_id", own.ID).
		AssertSessionHas(workspaces.SessionKey, own.ID)
	signedIn.GetJSON("/test/member?workspace_id=999").AssertJSONPath("workspace_id", own.ID)
	// The person's menu names their own address, and nobody else's.
	signedIn.Get("/").AssertProp("workspace.id", own.ID).AssertProp("workspace.role", "owner").
		AssertProp("auth.user.email", ana.Email).AssertDontSee(bob.Email)
}

func TestARemovedMemberLosesAccessOnTheNextRequest(t *testing.T) {
	client := tests.New(t, withOperationalRoutes)
	ana, workspace := member(t, client, models.RoleOperator)
	signedIn := client.ActingAs(&ana)
	signedIn.GetJSON("/test/member").AssertOK()

	_, err := model.Query[models.WorkspaceMember]().
		Where("workspace_id", "=", workspace.ID).Where("user_id", "=", ana.ID).Delete(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	signedIn.GetJSON("/test/member").AssertForbidden()
	signedIn.WithoutRedirects().Get("/").AssertRedirectToRoute("onboarding")
}

func TestAnOperatorFailsAnOwnerCheck(t *testing.T) {
	client := tests.New(t, withOperationalRoutes)
	owner, workspace := member(t, client, models.RoleOwner)
	operator, _ := member(t, client, models.RoleOperator, workspace)

	client.ActingAs(&owner).GetJSON("/test/owner").AssertOK()
	client.ActingAs(&operator).GetJSON("/test/owner").AssertForbidden()
	client.ActingAs(&operator).GetJSON("/test/member").AssertOK()
	client.AssertDatabaseHas("workspace_members", db.Values{"user_id": operator.ID, "role": "operator"})
}
