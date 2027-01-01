/** The look shared by the text controls. */
export const controlStyles =
    'w-full rounded-xl border border-control-border bg-field px-4 text-base text-text outline-none transition-[border-color,box-shadow,background-color] placeholder:text-placeholder hover:border-control-border-hover focus:border-brand focus:bg-field-focus focus:shadow-[0_0_0_1px_var(--color-brand),0_0_0_4px_color-mix(in_srgb,var(--color-brand-strong)_16%,transparent),0_0_1.25rem_color-mix(in_srgb,var(--color-brand-strong)_42%,transparent)] focus-visible:outline-none disabled:opacity-55 aria-invalid:border-danger';

/** Set apart from what can be edited, for a value that is only shown. */
export const lockedStyles =
    'border-dashed text-muted hover:border-control-border focus:border-control-border-hover focus:bg-field focus:shadow-none focus-visible:outline-2';
