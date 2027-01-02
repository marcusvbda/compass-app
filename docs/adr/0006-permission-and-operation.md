# ADR 0006: Permission apart from the operation

| | |
| --- | --- |
| Status | Accepted |
| Date | 2027-01-01 |

## Context

The role `owner` said two things at once: what a person may do, and that they do none of the work. An owner had no responsibilities and could be given no task. That fails someone who works alone, whose maestro has nobody else to give work to, and a small agency, whose owner carries out much of it.

## Decision

Two questions, answered apart.

**What a person may do** is their role in `workspace_members.role`.

| Role | May |
| --- | --- |
| `owner` | Everything. One per workspace |
| `admin` | Configure the workspace, its maestro, and its team, as the owner does. Not reach the owner or another administrator, nor make one |
| `operator` | Work, and change their own account |

`Membership.Manageable` is the one place that says whom each role invites, changes, and removes.

**What a person does in the operation** is the same for all three:

- `responsibilities` is what the maestro reads to give them work. It is data, never an instruction to it.
- `position` is free text for an operator. For whoever runs the workspace it is always "Administrador", taken from the role by `workspaces.PositionOf`. What the column holds is ignored, and no request writes it.
- `participates_in_operation` is whether they can be given work. It is on by default. Only an owner or an administrator can turn it off, and the database refuses it for an operator.

## Contracts

- `workspaces.Assignable` lists who can be given work in a workspace. The maestro and anyone who creates a task choose from it, and from nowhere else.
- `workspaces.Administrators` lists who hears of a problem in the operation: whoever runs the workspace, in the operation or not. It never goes to an operator.

The maestro's plan uses the first ([ADR 0009](0009-from-plan-to-board.md)). The second has no caller yet: it is ready and tested for the delay alerts.

## Consequences

- Leaving the operation changes no permission, and no permission puts someone in the operation.
- Someone demoted to operator is in the operation again, and needs a position.
- A change of role reaches the person's open pages over the WebSocket. The server applies it on the next request either way.
