import type { Mood } from '@/components/maestro/maestroMotion';
import type { LinkState } from '@/features/auth/useConfirmEmail';

/** What stands beside each authentication card: the brand line and the maestro's mood. */
export const scenes = {
    login: { headline: 'auth.layout.headline', lede: 'auth.layout.lede', mood: 'conducting' },
    register: { headline: 'auth.scenes.register.headline', lede: 'auth.scenes.register.lede', mood: 'eager' },
    forgot: { headline: 'auth.scenes.forgot.headline', lede: 'auth.scenes.forgot.lede', mood: 'pensive' },
    sent: { headline: 'auth.scenes.sent.headline', lede: 'auth.scenes.sent.lede', mood: 'conducting' },
    reset: { headline: 'auth.scenes.reset.headline', lede: 'auth.scenes.reset.lede', mood: 'conducting' },
    updated: { headline: 'auth.scenes.updated.headline', lede: 'auth.scenes.updated.lede', mood: 'cheerful' },
    waiting: { headline: 'auth.scenes.waiting.headline', lede: 'auth.scenes.waiting.lede', mood: 'attentive' },
    confirm: { headline: 'auth.scenes.confirm.headline', lede: 'auth.scenes.confirm.lede', mood: 'attentive' },
    confirmed: { headline: 'auth.scenes.confirmed.headline', lede: 'auth.scenes.confirmed.lede', mood: 'cheerful' },
    invitation: {
        headline: 'auth.scenes.invitation.headline',
        lede: 'auth.scenes.invitation.lede',
        mood: 'cheerful',
    },
    expired: { headline: 'auth.scenes.expired.headline', lede: 'auth.scenes.expired.lede', mood: 'downcast' },
} as const satisfies Record<string, { headline: string; lede: string; mood: Mood }>;

export type SceneName = keyof typeof scenes;

/** The scene of an email confirmation link. */
export function linkScene(state: LinkState): SceneName {
    if (state === 'valid') {
        return 'confirm';
    }

    return state === 'confirmed' ? 'confirmed' : 'expired';
}

/** The scene of a page, from its component name and props. */
export function sceneFor(
    page: string,
    props: { state?: LinkState; valid?: boolean; offer?: { state: string } },
): SceneName {
    switch (page) {
        case 'Auth/Invitation':
            if (props.offer?.state === 'used') {
                return 'login';
            }

            return props.offer?.state === 'expired' || props.offer?.state === 'invalid' ? 'expired' : 'invitation';
        case 'Auth/Register':
            return 'register';
        case 'Auth/ForgotPassword':
            return 'forgot';
        case 'Auth/ForgotPasswordSent':
            return 'sent';
        case 'Auth/ResetPassword':
            return props.valid ? 'reset' : 'expired';
        case 'Auth/PasswordUpdated':
            return 'updated';
        case 'Auth/VerifyNotice':
            return 'waiting';
        case 'Auth/VerifyEmail':
            return linkScene(props.state ?? 'invalid');
        default:
            return 'login';
    }
}
