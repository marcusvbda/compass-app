/** Holds the place of the maestro's fields while they are on their way. */
export function MaestroStepSkeleton() {
    return (
        <div aria-busy="true" data-testid="maestro-step-skeleton" className="motion-safe:animate-pulse">
            {['h-10', 'h-28', 'h-10', 'h-12'].map((height, index) => (
                <div key={index} className="mb-6">
                    <div className="mb-2 h-3 w-28 rounded bg-line" />
                    <div className={`${height} rounded-lg bg-line`} />
                </div>
            ))}
        </div>
    );
}
