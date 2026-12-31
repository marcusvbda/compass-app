import { Head, usePage } from '@inertiajs/react';
import { CircleCheck, CircleDashed, Clock, Mail, TriangleAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { ConfirmPopover } from '@/components/ui/ConfirmPopover';
import { RemoveBadge } from '@/components/ui/RemoveBadge';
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
import { settingsFrame } from '@/layouts/settings/settingsFrame';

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

    const forgetFailures = () => {
        invite.reset();
        revoke.reset();
        removeMember.reset();
    };

    // The button that was pressed is gone, so the focus would fall to the page.
    const focusInvite = () => form.current?.querySelector('input')?.focus();

    // A failure is shown where it was asked for, unless that person is no longer there.
    const revokeGone = !invitations.some((person) => person.id === revoke.variables);
    const removeGone = !members.some((person) => person.id === removeMember.variables?.id);
    const lost = (revokeGone ? revoke.error : null) ?? (removeGone ? removeMember.error : null);

    return (
        <SettingsFrame>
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
                <RequestError error={lost} />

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
                        <ul aria-label={t('settings.team.members')} className="grid gap-3.5">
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
                                    remove={
                                        <ConfirmPopover
                                            trigger={
                                                <RemoveBadge
                                                    aria-label={t('settings.team.remove', { name: person.name })}
                                                />
                                            }
                                            title={t('settings.team.removeDialog.title', { name: person.name })}
                                            description={t('settings.team.removeDialog.description', {
                                                name: person.name,
                                                workspace: workspace?.name ?? '',
                                            })}
                                            confirmLabel={t('settings.team.removeDialog.confirm')}
                                            cancelLabel={t('settings.team.removeDialog.cancel')}
                                            tone="danger"
                                            pending={removeMember.isPending && removeMember.variables.id === person.id}
                                            error={removeMember.variables?.id === person.id ? removeMember.error : null}
                                            onOpen={forgetFailures}
                                            onConfirm={() => removeMember.mutateAsync(person).then(focusInvite)}
                                        />
                                    }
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
                        <ul aria-label={t('settings.team.pending')} className="grid gap-3.5">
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
                                        remove={
                                            <ConfirmPopover
                                                trigger={
                                                    <RemoveBadge
                                                        aria-label={t('settings.team.revoke', { name: person.name })}
                                                    />
                                                }
                                                title={t('settings.team.revokeDialog.title')}
                                                description={t('settings.team.revokeDialog.description', {
                                                    name: person.name,
                                                    email: person.email,
                                                })}
                                                confirmLabel={t('settings.team.revokeDialog.confirm')}
                                                cancelLabel={t('settings.team.revokeDialog.cancel')}
                                                tone="danger"
                                                pending={revoke.isPending && revoke.variables === person.id}
                                                error={revoke.variables === person.id ? revoke.error : null}
                                                onOpen={forgetFailures}
                                                onConfirm={() => revoke.mutateAsync(person.id).then(focusInvite)}
                                            />
                                        }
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
        </SettingsFrame>
    );
}

Team.layout = settingsFrame;
