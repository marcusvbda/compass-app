import { Head, usePage } from '@inertiajs/react';
import { CircleCheck, CircleDashed, Clock, Mail, TriangleAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { OnboardingStage } from '@/features/onboarding/OnboardingStage';
import { type SavedMaestro, savedValues } from '@/features/onboarding/savedMaestro';
import { SettingsFrame, SettingsPanel } from '@/features/settings/SettingsFrame';
import { InviteForm } from '@/features/team/InviteForm';
import { PersonCard } from '@/features/team/PersonCard';
import { PersonDialog } from '@/features/team/PersonDialog';
import { inviteEmailSchema, type Person, teamLimits } from '@/features/team/schemas';
import { type Member, type Pending, type Team as TeamData, useTeam } from '@/features/team/useTeam';
import { VisibilityField } from '@/features/team/VisibilityField';
import { defaultAccent, useAccent } from '@/lib/accent';
import { useReloadOnSubscribe } from '@/lib/realtime';
import { useValidatedForm } from '@/lib/useValidatedForm';
import type { SharedProps } from '@/types/page';

const badges = {
    sending: { icon: CircleDashed, tone: 'brand' },
    sent: { icon: Mail, tone: 'brand' },
    failed: { icon: TriangleAlert, tone: 'danger' },
    expired: { icon: Clock, tone: 'danger' },
} as const;

/** Who the dialog is about: someone new, an invitation, or a member. */
type Asking =
    | { kind: 'new'; person: Person }
    | { kind: 'invitation'; person: Pending }
    | { kind: 'member'; person: Member };

/** Who is about to lose their place: someone invited, or someone in the team. */
type Leaving = { kind: 'invitation'; person: Pending } | { kind: 'member'; person: Member };

interface TeamProps {
    ownerEmail: string;
    maestro: SavedMaestro;
    team: TeamData;
}

export default function Team({ ownerEmail, maestro, team }: TeamProps) {
    const { workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();
    const accent = workspace?.accentColor || defaultAccent;
    useAccent(accent);
    // Emails leave and people join while the page is open.
    useReloadOnSubscribe(`workspaces.${workspace?.id}.setup`, 'team');

    const email = useValidatedForm(inviteEmailSchema, { email: '' });
    const { invite, updateInvitation, revoke, updateMember, removeMember, visibility } = useTeam();
    const [asking, setAsking] = useState<Asking | null>(null);
    const [leaving, setLeaving] = useState<Leaving | null>(null);
    const [character] = useState(() => savedValues(maestro));
    const form = useRef<HTMLDivElement>(null);

    const { members, invitations } = team;
    const used = members.length + invitations.length;

    const line = () => {
        if (members.length > 0) {
            return t('settings.team.say.team', { count: members.length });
        }

        return t(invitations.length > 0 ? 'settings.team.say.waiting' : 'settings.team.say.alone');
    };

    const open = (next: Asking) => {
        invite.reset();
        updateInvitation.reset();
        updateMember.reset();
        removeMember.reset();
        setAsking(next);
    };

    const mutation = asking?.kind === 'new' ? invite : asking?.kind === 'invitation' ? updateInvitation : updateMember;

    const save = (person: Person, fail: (errors: Record<string, string>) => void) => {
        const options = {
            onSuccess: () => {
                if (asking?.kind === 'new') {
                    email.reset();
                }
                setAsking(null);
            },
            onError: ({ failure }: { failure: { kind: string; fields?: Record<string, string> } }) => {
                if (failure.kind === 'validation' && failure.fields) {
                    fail(failure.fields);
                }
            },
        };
        if (asking?.kind === 'new') {
            invite.mutate(person, options);
        } else if (asking?.kind === 'invitation') {
            updateInvitation.mutate({ ...asking.person, ...person }, options);
        } else if (asking?.kind === 'member') {
            updateMember.mutate({ ...asking.person, ...person }, options);
        }
    };

    const askToRemove = (next: Leaving) => {
        invite.reset();
        revoke.reset();
        removeMember.reset();
        setLeaving(next);
    };

    const removing = revoke.isPending || removeMember.isPending;

    const confirmRemoval = () => {
        const onSettled = () => {
            setLeaving(null);
            // Its button is gone, so the focus would fall to the page.
            form.current?.querySelector('input')?.focus();
        };
        if (leaving?.kind === 'invitation') {
            revoke.mutate(leaving.person.id, { onSettled });
        } else if (leaving?.kind === 'member') {
            removeMember.mutate(leaving.person, { onSettled });
        }
    };

    const dialog = leaving?.kind === 'member' ? 'removeDialog' : 'revokeDialog';

    return (
        <SettingsFrame section="team">
            <Head title={t('settings.title')} />
            <SettingsPanel
                title={t('settings.team.title')}
                description={t('settings.team.description')}
                aside={
                    <OnboardingStage
                        step="team"
                        accent={accent}
                        maestro={character}
                        onEyes={() => undefined}
                        name={maestro.name}
                        line={line()}
                    />
                }
            >
                <div ref={form}>
                    <InviteForm
                        email={email}
                        ownEmail={ownerEmail}
                        taken={[...members, ...invitations].map((person) => person.email)}
                        full={used >= teamLimits.invitations}
                        onAddress={(address) =>
                            open({
                                kind: 'new',
                                person: { email: address, name: '', position: '', responsibilities: '' },
                            })
                        }
                    />
                </div>
                <p className="mt-2 text-right text-xs text-subtle tabular-nums">
                    {t('settings.team.seats', { used, max: teamLimits.invitations })}
                </p>
                <RequestError error={revoke.error ?? removeMember.error} />
                {removeMember.isSuccess && (
                    <Alert variant="success" className="mt-4">
                        {t('settings.team.removed', { name: removeMember.variables.name })}
                    </Alert>
                )}

                {used === 0 && (
                    <p className="mt-4 rounded-xl border border-dashed border-control-border/60 px-4 py-8 text-center text-muted">
                        {t('settings.team.empty')}
                    </p>
                )}

                {members.length > 0 && (
                    <>
                        <h2 className="mt-4 mb-2.5 text-[0.8125rem] font-medium text-muted">
                            {t('settings.team.members')}
                        </h2>
                        <ul aria-label={t('settings.team.members')} className="grid gap-2.5">
                            {members.map((person) => (
                                <PersonCard
                                    key={person.id}
                                    person={person}
                                    badge={{
                                        label: t('settings.team.status.member'),
                                        icon: <CircleCheck aria-hidden />,
                                        tone: 'success',
                                    }}
                                    onEdit={() => open({ kind: 'member', person })}
                                    onRemove={() => askToRemove({ kind: 'member', person })}
                                    removeLabel={t('settings.team.remove', { name: person.name })}
                                    removing={removeMember.isPending && removeMember.variables.id === person.id}
                                />
                            ))}
                        </ul>
                    </>
                )}

                {invitations.length > 0 && (
                    <>
                        <h2 className="mt-5 mb-2.5 text-[0.8125rem] font-medium text-muted">
                            {t('settings.team.pending')}
                        </h2>
                        <ul aria-label={t('settings.team.pending')} className="grid gap-2.5">
                            {invitations.map((person) => {
                                const { icon: Icon, tone } = badges[person.status];

                                return (
                                    <PersonCard
                                        key={person.id}
                                        person={person}
                                        badge={{
                                            label: t(`settings.team.status.${person.status}`),
                                            icon: <Icon aria-hidden />,
                                            tone,
                                        }}
                                        onEdit={() => open({ kind: 'invitation', person })}
                                        onRemove={() => askToRemove({ kind: 'invitation', person })}
                                        removeLabel={t('settings.team.revoke', { name: person.name })}
                                        removing={revoke.isPending && revoke.variables === person.id}
                                    />
                                );
                            })}
                        </ul>
                    </>
                )}

                <VisibilityField
                    value={visibility.isPending ? visibility.variables : team.visibility}
                    onChange={(choice) => visibility.mutate(choice)}
                />
                <RequestError error={visibility.error} />
                {invite.isSuccess && !asking && (
                    <Alert variant="success" className="mt-4">
                        {t('settings.team.invited')}
                    </Alert>
                )}
            </SettingsPanel>

            {asking && (
                <PersonDialog
                    person={asking.person}
                    editing={asking.kind !== 'new'}
                    nameLocked={asking.kind === 'member'}
                    maestroName={maestro.name}
                    saving={mutation.isPending}
                    error={mutation.error}
                    onSave={save}
                    onClose={() => setAsking(null)}
                />
            )}

            <Dialog
                open={leaving !== null}
                onClose={() => setLeaving(null)}
                title={t(`settings.team.${dialog}.title`, { name: leaving?.person.name ?? '' })}
                description={t(`settings.team.${dialog}.description`, {
                    name: leaving?.person.name ?? '',
                    email: leaving?.person.email ?? '',
                    workspace: workspace?.name ?? '',
                })}
                closeLabel={t('settings.close')}
                footer={
                    <>
                        <Button variant="secondary" disabled={removing} onClick={() => setLeaving(null)}>
                            {t(`settings.team.${dialog}.cancel`)}
                        </Button>
                        <Button loading={removing} onClick={confirmRemoval}>
                            {t(`settings.team.${dialog}.confirm`)}
                        </Button>
                    </>
                }
            />
        </SettingsFrame>
    );
}
