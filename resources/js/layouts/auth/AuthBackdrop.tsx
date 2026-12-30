interface AuthBackdropProps {
    /** Three short milestones, drawn as two lines each. */
    milestones: [[string, string], [string, string], [string, string]];
}

const milestonePositions = [
    { x: [651, 652], y: [898, 919] },
    { x: [811, 811], y: [882, 903] },
    { x: [954, 954], y: [862, 883] },
];

const color = (name: string) => `var(--${name})`;
const stop = (name: string, offset?: number, opacity?: number) => (
    <stop offset={offset} stopOpacity={opacity} style={{ stopColor: color(name) }} />
);

/** The curves and milestones behind the form. Decorative. */
export function AuthBackdrop({ milestones }: AuthBackdropProps) {
    return (
        <svg className="auth-backdrop" viewBox="0 0 2048 1152" fill="none" aria-hidden="true">
            <defs>
                <linearGradient id="arcA" x1="568" y1="392" x2="860" y2="770" gradientUnits="userSpaceOnUse">
                    {stop('art-flame-soft', 0, 0.75)}
                    {stop('art-arc', 0.45, 0.6)}
                    {stop('art-arc-fade', 1, 0.25)}
                </linearGradient>
                <linearGradient id="hot" x1="672" y1="0" x2="778" y2="0" gradientUnits="userSpaceOnUse">
                    {stop('art-hot')}
                    {stop('art-hot-core', 0.5)}
                    {stop('art-hot', 1)}
                </linearGradient>
                <linearGradient id="cool" x1="838" y1="0" x2="928" y2="0" gradientUnits="userSpaceOnUse">
                    {stop('art-cool-start')}
                    {stop('art-cool-end', 1)}
                </linearGradient>
                <linearGradient id="tail" x1="980" y1="0" x2="1085" y2="0" gradientUnits="userSpaceOnUse">
                    {stop('art-tail')}
                    {stop('art-tail', 1, 0)}
                </linearGradient>
                <linearGradient id="wave" x1="470" y1="0" x2="1040" y2="0" gradientUnits="userSpaceOnUse">
                    {stop('art-wave-start', 0, 0)}
                    {stop('art-wave-start', 0.3)}
                    {stop('art-wave-mid', 0.7)}
                    {stop('art-wave-end', 1)}
                </linearGradient>
                <radialGradient id="ng">
                    {stop('art-ember', 0.45, 0.5)}
                    {stop('art-ember', 1, 0)}
                </radialGradient>
                <filter id="soft" x="-30%" y="-30%" width="160%" height="160%">
                    <feGaussianBlur stdDeviation="38" />
                </filter>
                <clipPath id="under">
                    <path d="M432 1152C640 1030 850 930 1082 780L1082 500 300 500 300 1152Z" />
                </clipPath>
                <filter id="blur" x="-20%" y="-300%" width="140%" height="700%">
                    <feGaussianBlur stdDeviation="7" />
                </filter>
            </defs>

            <path
                d="M432 1152C640 1030 850 930 1082 780C960 760 760 800 640 900C560 970 500 1060 432 1152Z"
                fill={color('art-hill')}
                opacity=".5"
                filter="url(#soft)"
                clipPath="url(#under)"
            />
            <path d="M432 1152C640 1030 850 930 1082 780" stroke={color('art-hill-edge')} strokeOpacity=".32" />
            <path d="M568 392C740 432 872 560 876 696C876 728 868 748 852 762" stroke="url(#arcA)" strokeWidth="1.3" />
            <path
                d="M622 292C800 322 932 450 938 596C938 668 908 722 838 792"
                stroke={color('art-arc-dim')}
                strokeOpacity=".33"
            />
            <g stroke={color('art-arc-dash')} strokeWidth="1.6" strokeLinecap="round">
                <path
                    d="M660 236C850 270 976 440 981 596C983 664 966 720 942 768"
                    strokeOpacity=".26"
                    strokeDasharray="1.6 9"
                />
                <path d="M250 268C340 208 470 178 590 188" strokeOpacity=".34" strokeDasharray="1.6 11" />
            </g>
            <g fill={color('art-flame')}>
                <circle cx="415" cy="211" r="1.6" />
                <circle cx="657" cy="217" r="1.4" opacity=".7" />
                <circle cx="674" cy="383" r="1.4" opacity=".7" />
                <circle cx="680" cy="380" r="1" opacity=".6" />
                <circle cx="620" cy="522" r="1.2" />
            </g>
            <circle cx="620" cy="522" r="3.6" stroke={color('art-flame')} strokeWidth="1.2" />
            <path
                d="M470 887C540 886 580 862 625 850M670 832C735 806 765 766 872 765C940 765 990 781 1041 798"
                stroke="url(#wave)"
                strokeWidth="1.5"
            />
            <path d="M674 842L778 829" stroke={color('art-ember')} strokeWidth="7" filter="url(#blur)" opacity=".9" />
            <path d="M673 845.500L776 828.500" stroke="url(#hot)" strokeWidth="3.6" />
            <path d="M840 821.500L928 812.500" stroke="url(#cool)" strokeWidth="3.4" />
            <path d="M979 808L1040 798Q1066 790 1086 778" stroke="url(#tail)" strokeWidth="2.4" />

            <circle cx="648" cy="846" r="44" fill="url(#ng)" />
            <circle cx="648" cy="846" r="24" fill={color('art-node')} stroke={color('art-flame')} strokeWidth="1.8" />
            <path
                d="M640 847l6 7 12-15"
                stroke={color('color-light')}
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <circle cx="810" cy="824" r="52" fill="url(#ng)" />
            <circle cx="810" cy="824" r="34" stroke={color('art-flame')} strokeOpacity=".4" />
            <circle
                cx="810"
                cy="824"
                r="28"
                fill={color('art-node-warm')}
                stroke={color('art-flame')}
                strokeWidth="1.8"
            />
            <g stroke={color('art-flame-soft')} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="810" cy="824" r="14" />
                <path d="M810 815v9.500l6 4" />
            </g>
            <circle
                cx="953"
                cy="810"
                r="25.500"
                fill={color('art-node-cool')}
                stroke={color('art-node-ring')}
                strokeWidth="1.4"
            />
            <circle cx="953" cy="810" r="6" fill={color('color-brand')} />

            <g fill={color('art-label')} fontSize="17" textAnchor="middle">
                {milestones.map((lines, milestone) =>
                    lines.map((line, index) => (
                        <text
                            key={line}
                            x={milestonePositions[milestone].x[index]}
                            y={milestonePositions[milestone].y[index]}
                        >
                            {line}
                        </text>
                    )),
                )}
            </g>
        </svg>
    );
}
