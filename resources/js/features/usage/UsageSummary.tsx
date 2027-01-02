import { CircleCheck, Infinity as NoCap, OctagonX, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { amounts, nearPercent, type Usage } from '@/features/usage/usage';
import { dayText } from '@/lib/day';

const states = {
    within: { icon: CircleCheck, tone: 'success' },
    near: { icon: TriangleAlert, tone: 'warning' },
    reached: { icon: OctagonX, tone: 'stopped' },
    uncapped: { icon: NoCap, tone: 'neutral' },
} as const satisfies Record<Usage['state'], { icon: typeof CircleCheck; tone: BadgeTone }>;

interface UsageSummaryProps {
    usage: Usage;
    /** The maestro's. */
    name: string;
}

/** What was used, how far it can go, and what happens there. */
export function UsageSummary({ usage, name }: UsageSummaryProps) {
    const { t, i18n } = useTranslation();
    const { state, percent, unpriced } = usage;
    const { icon: Icon, tone } = states[state];
    const shown = amounts(usage, i18n.language);
    const day = dayText(usage.renews, i18n.language);
    const month = new Intl.DateTimeFormat(i18n.language, { month: 'long' }).format(new Date(`${usage.start}T12:00:00`));
    const capped = state !== 'uncapped';

    return (
        <section className="usage" data-state={state}>
            <header className="usage-head">
                <h2>{t('settings.usage.month', { month })}</h2>
                <Badge icon={<Icon aria-hidden />} tone={tone}>
                    {t(`settings.usage.state.${state}`)}
                </Badge>
            </header>
            <p className="usage-spent">
                <b>{shown.spent}</b>
                {capped && <span>{t('settings.usage.of', { cap: shown.cap })}</span>}
            </p>
            {capped && (
                <div
                    role="meter"
                    aria-label={t('settings.usage.meter')}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    aria-valuetext={t('settings.usage.meterText', { spent: shown.spent, cap: shown.cap, percent })}
                    className="usage-meter"
                >
                    <i style={{ width: `${percent}%` }} />
                    <i aria-hidden className="usage-mark" style={{ left: `${nearPercent}%` }} />
                </div>
            )}
            {(state === 'near' || state === 'reached') && (
                <div role="status" className="usage-notice">
                    <Icon aria-hidden />
                    <div>
                        <p>{t(`settings.usage.${state}.title`, { name, percent })}</p>
                        <p>{t(`settings.usage.${state}.description`, { name, day, cap: shown.cap })}</p>
                    </div>
                </div>
            )}
            <dl className="usage-facts">
                <div>
                    <dt>{t('settings.usage.cap')}</dt>
                    <dd>{capped ? shown.cap : t('settings.usage.noCap')}</dd>
                </div>
                {capped && (
                    <div>
                        <dt>{t('settings.usage.left')}</dt>
                        <dd>{shown.left}</dd>
                    </div>
                )}
                <div>
                    <dt>{t('settings.usage.renews')}</dt>
                    <dd>{day}</dd>
                </div>
            </dl>
            <p className="usage-note">
                {t('settings.usage.currency')}
                {unpriced > 0 && <> {t('settings.usage.unpriced', { count: unpriced })}</>}
            </p>
        </section>
    );
}
