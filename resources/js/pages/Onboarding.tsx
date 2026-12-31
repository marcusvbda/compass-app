import { Head, usePage } from '@inertiajs/react';
import { ArrowRight, LogOut, Sparkles } from 'lucide-react';
import { LazyMotion, MotionConfig } from 'motion/react';
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppLogo } from '@/components/brand/AppLogo';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Stepper } from '@/components/ui/Stepper';
import { useLogout } from '@/features/auth/useLogout';
import { initialEyes } from '@/features/onboarding/eyePlacement';
import { MaestroStepSkeleton } from '@/features/onboarding/MaestroStepSkeleton';
import { OnboardingStage } from '@/features/onboarding/OnboardingStage';
import {
    type MaestroValues,
    maestroSchema,
    type WorkspaceValues,
    workspaceSchema,
} from '@/features/onboarding/schemas';
import { useWizardSteps } from '@/features/onboarding/useWizardSteps';
import { WorkspaceStep } from '@/features/onboarding/WorkspaceStep';
import { defaultAccent, defaultEyeColor, useAccent } from '@/lib/accent';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useValidatedForm } from '@/lib/useValidatedForm';
import type { SharedProps } from '@/types/page';

// Not part of the first load: each step after the first comes in a file of its own.
const loadMaestroStep = () => import('@/features/onboarding/MaestroStep');
const MaestroStep = lazy(() => loadMaestroStep().then((loaded) => ({ default: loaded.MaestroStep })));
const motionFeatures = () => import('@/features/onboarding/motionFeatures').then((loaded) => loaded.default);

/** Every step of the onboarding. Only the first two exist. */
const stepNames = ['workspace', 'maestro', 'autonomy', 'team', 'plan'] as const;

/** What the maestro comments on in the first step: the last thing answered. */
type Topic = 'name' | 'color' | 'about';

export default function Onboarding() {
    const { appName } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();
    const formId = useId();
    const noticeId = useId();
    const phone = useMediaQuery('(max-width: 767px)');
    const logout = useLogout();

    const [initial] = useState(() => ({
        workspace: { name: '', color: defaultAccent, about: '' } as WorkspaceValues,
        maestro: {
            name: t('onboarding.maestro.defaultName'),
            shape: 'ball',
            eyeColor: defaultEyeColor,
            tone: 'light',
            own: null,
            eyes: initialEyes,
        } as MaestroValues,
    }));
    const workspace = useValidatedForm(workspaceSchema, initial.workspace);
    const maestro = useValidatedForm(maestroSchema, initial.maestro);
    const [topic, setTopic] = useState<Topic>('name');
    const dirty = JSON.stringify([workspace.values, maestro.values]) !== JSON.stringify(Object.values(initial));
    const wizard = useWizardSteps(dirty);
    useAccent(workspace.values.color);

    const step = wizard.step === 0 ? 'workspace' : 'maestro';

    // Fetched while the first step is being filled, so that moving on does not wait.
    useEffect(() => void loadMaestroStep(), []);

    // The heading of a new step takes the focus, but not the first one shown.
    const heading = useRef<HTMLHeadingElement>(null);
    const shown = useRef(step);
    useEffect(() => {
        if (shown.current !== step) {
            shown.current = step;
            heading.current?.focus();
        }
    }, [step]);

    const maestroName = maestro.values.name.trim() || t('onboarding.maestro.defaultName');
    const workspaceName = workspace.values.name.trim();

    const workspaceLine = () => {
        if (topic === 'color') {
            return t('onboarding.workspace.say.color');
        }
        if (topic === 'about' && workspace.values.about.trim().length > 40) {
            return t('onboarding.workspace.say.about');
        }
        const characters = Array.from(workspaceName);

        return characters.length > 1
            ? t('onboarding.workspace.say.named', {
                  name: characters.length > 32 ? `${characters.slice(0, 31).join('')}…` : workspaceName,
              })
            : t('onboarding.workspace.say.hello', { name: maestroName });
    };

    const signOut = () => {
        wizard.release();
        logout.mutate(undefined, { onError: wizard.rearm });
    };

    return (
        <LazyMotion features={motionFeatures} strict>
            <MotionConfig reducedMotion="user">
                <Head title={t(`onboarding.${step}.title`)} />
                <div className="onboarding">
                    <header className="onboarding-topbar">
                        <AppLogo name={appName} className="justify-self-start" />
                        <Stepper
                            steps={stepNames.map((name) => ({ id: name, label: t(`onboarding.steps.${name}`) }))}
                            current={wizard.step}
                            label={t('onboarding.steps.label')}
                            position={t('onboarding.steps.position', {
                                current: wizard.step + 1,
                                total: stepNames.length,
                            })}
                            onSelect={wizard.back}
                        />
                        <Button
                            variant="ghost"
                            className="justify-self-end"
                            loading={logout.isPending && wizard.leaving === null}
                            disabled={logout.isPending}
                            onClick={() => !wizard.ask('signOut') && signOut()}
                        >
                            <LogOut aria-hidden className="size-4" />
                            <span className="max-md:sr-only">{t('auth.logout')}</span>
                        </Button>
                    </header>

                    <main className="onboarding-panel">
                        <section className="onboarding-lead">
                            <h1
                                ref={heading}
                                tabIndex={-1}
                                className="relative z-10 text-[1.75rem] leading-tight font-medium text-balance outline-none"
                            >
                                {t(`onboarding.${step}.title`)}
                            </h1>
                            <p className="relative z-10 mt-2 max-w-[46ch] font-[350] text-muted">
                                {t(`onboarding.${step}.description`)}
                            </p>
                            {/* As on the sign-in, phones go straight to the form. Step 2 keeps him: he is the preview. */}
                            {!(phone && step === 'workspace') && (
                                <OnboardingStage
                                    step={step}
                                    accent={workspace.values.color}
                                    maestro={maestro.values}
                                    onEyes={(eyes) => maestro.set('eyes', eyes)}
                                    name={maestroName}
                                    line={
                                        step === 'workspace'
                                            ? workspaceLine()
                                            : t(`onboarding.maestro.tones.${maestro.values.tone}.say`)
                                    }
                                />
                            )}
                        </section>

                        <div className="onboarding-form">
                            <RequestError error={logout.error} />
                            {step === 'workspace' ? (
                                <WorkspaceStep
                                    id={formId}
                                    values={workspace.values}
                                    errors={workspace.errors}
                                    onChange={(field, value) => {
                                        workspace.set(field, value);
                                        setTopic(field);
                                    }}
                                    onBlur={workspace.validateField}
                                    onSubmit={(event) => {
                                        event.preventDefault();
                                        if (workspace.validate(event.currentTarget)) {
                                            wizard.next();
                                        }
                                    }}
                                />
                            ) : (
                                <Suspense fallback={<MaestroStepSkeleton />}>
                                    <MaestroStep
                                        id={formId}
                                        values={maestro.values}
                                        errors={maestro.errors}
                                        onChange={maestro.set}
                                        onBlur={maestro.validateField}
                                        // There is no next step yet.
                                        onSubmit={(event) => event.preventDefault()}
                                    />
                                </Suspense>
                            )}
                        </div>
                    </main>

                    <footer className="onboarding-bottombar">
                        <p id={noticeId} className="flex items-center gap-3 text-sm text-muted">
                            <Sparkles
                                aria-hidden
                                className="size-8.5 shrink-0 rounded-full border border-brand/45 bg-brand/5 p-2 text-brand"
                            />
                            {t(step === 'workspace' ? 'onboarding.reassurance' : 'onboarding.unavailable')}
                        </p>
                        <div className="flex shrink-0 gap-3">
                            {step === 'maestro' && (
                                <Button variant="secondary" className="max-md:flex-1" onClick={wizard.back}>
                                    {t('onboarding.back')}
                                </Button>
                            )}
                            {/* Keyed, so that the click that advances does not reach the button that replaces it. */}
                            <Button
                                key={step}
                                type="submit"
                                form={formId}
                                disabled={step === 'maestro'}
                                aria-describedby={step === 'maestro' ? noticeId : undefined}
                                className="min-w-37 max-md:flex-1"
                            >
                                {t('onboarding.continue')}
                                <ArrowRight aria-hidden className="size-4" />
                            </Button>
                        </div>
                    </footer>
                </div>

                <Dialog
                    open={wizard.leaving !== null}
                    onClose={wizard.stay}
                    title={t('onboarding.leave.title')}
                    description={t('onboarding.leave.description')}
                    closeLabel={t('onboarding.leave.stay')}
                    footer={
                        <>
                            <Button variant="secondary" disabled={logout.isPending} onClick={wizard.stay}>
                                {t('onboarding.leave.stay')}
                            </Button>
                            <Button
                                loading={logout.isPending}
                                onClick={() => {
                                    if (wizard.leaving === 'signOut') {
                                        signOut();
                                    } else {
                                        wizard.exit(() => {
                                            workspace.reset();
                                            maestro.reset();
                                        });
                                    }
                                }}
                            >
                                {t('onboarding.leave.confirm')}
                            </Button>
                        </>
                    }
                />
            </MotionConfig>
        </LazyMotion>
    );
}
