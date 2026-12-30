/**
 * The brand line. Its last word and the dot never wrap apart, so the dot cannot
 * start a line on its own.
 */
export function AuthHeadline({ text }: { text: string }) {
    const lastSpace = text.lastIndexOf(' ');

    return (
        <p className="auth-headline">
            {text.slice(0, lastSpace + 1)}
            <span className="auth-headline-end">
                {text.slice(lastSpace + 1)}
                <span aria-hidden className="auth-headline-dot" />
            </span>
        </p>
    );
}
