import { Head } from '@inertiajs/react';
import { ArrowRight, MailOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { useAcceptInvitation } from '@/features/invitation/useAcceptInvitation';
import { PasswordFields } from '@/features/auth/PasswordFields';
import { joinSchema, limits } from '@/features/auth/schemas';
import { useLogout } from '@/features/auth/useLogout';
import { useValidatedForm } from '@/lib/useValidatedForm';
import { AuthLayout } from '@/layouts/auth/AuthLayout';

/** What a link can do for whoever opened it. */
export interface Offer {
    state: 'register' | 'login' | 'accept' | 'other_account' | 'member' | 'expired' | 'used' | 'invalid';
    workspace: string;
    inviter: string;
    email: string;
    name: string;
}

function RegisterForm({ offer, token }: { offer: Offer; token: string }) {
    const { t } = useTranslation();
    const accept = useAcceptInvitation(token);
    const form = useValidatedForm(joinSchema, { name: offer.name, password: '', password_confirmation: '' });

    return (
        <form method="post" noValidate onSubmit={form.submit(accept)}>
            {/* Tells a password manager which account the new password belongs to. */}
            <input type="email" autoComplete="username" value={offer.email} readOnly hidden />
            <FormField label={t('invitation.register.name')} error={form.errors.name}>
                <Input
                    name="name"
                    autoComplete="name"
                    maxLength={limits.name}
                    readOnly={accept.isPending}
                    value={form.values.name}
                    onChange={(event) => form.set('name', event.target.value)}
                />
            </FormField>
            <PasswordFields values={form.values} errors={form.errors} onChange={form.set} readOnly={accept.isPending} />
            <RequestError error={accept.error} />
            <Button type="submit" className="auth-submit" trailingIcon={<ArrowRight />} loading={accept.isPending}>
                {t('invitation.register.submit')}
            </Button>
        </form>
    );
}

function AcceptButton({ token }: { token: string }) {
    const { t } = useTranslation();
    const accept = useAcceptInvitation(token);

    return (
        <div className="auth-status">
            <RequestError error={accept.error} />
            <Button
                className="auth-submit"
                trailingIcon={<ArrowRight />}
                loading={accept.isPending}
                onClick={() => accept.mutate({})}
            >
                {t('invitation.accept.submit')}
            </Button>
        </div>
    );
}

function SignOutToContinue({ token }: { token: string }) {
    const { t } = useTranslation();
    const logout = useLogout(`/invitations/${token}`);

    return (
        <div className="auth-status">
            <RequestError error={logout.error} />
            <Button className="auth-submit" loading={logout.isPending} onClick={() => logout.mutate()}>
                {t('invitation.otherAccount.submit')}
            </Button>
        </div>
    );
}

export default function Invitation({ offer, token }: { offer: Offer; token: string }) {
    const { t } = useTranslation();
    const { state } = offer;
    const key = state === 'other_account' ? 'otherAccount' : state;
    const title = t(`invitation.${key}.title`, { ...offer });
    const link = {
        login: { href: '/login', label: t('invitation.login.submit') },
        used: { href: '/login', label: t('invitation.used.submit') },
        member: { href: '/', label: t('invitation.member.submit') },
    };

    return (
        <>
            <Head title={title} />
            <Card
                headingLevel={1}
                eyebrow={
                    <>
                        <MailOpen aria-hidden />
                        {t('invitation.eyebrow')}
                    </>
                }
                title={title}
                description={t(`invitation.${key}.description`, { ...offer })}
            >
                {state === 'register' && <RegisterForm offer={offer} token={token} />}
                {state === 'accept' && <AcceptButton token={token} />}
                {state === 'other_account' && <SignOutToContinue token={token} />}
                {(state === 'login' || state === 'used' || state === 'member') && (
                    <div className="auth-status">
                        <ButtonLink href={link[state].href} className="auth-submit" trailingIcon={<ArrowRight />}>
                            {link[state].label}
                        </ButtonLink>
                    </div>
                )}
            </Card>
        </>
    );
}

Invitation.layout = [AuthLayout];
