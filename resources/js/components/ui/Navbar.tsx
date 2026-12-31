import { Link } from '@inertiajs/react';
import { Menu as MenuIcon, X } from 'lucide-react';
import { type ReactNode, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useLitLine } from '@/components/ui/useLitLine';

interface NavbarProps {
    brand: ReactNode;
    /** Beside the logo: where the person is working. */
    context?: ReactNode;
    pages: { href: string; label: string; current: boolean }[];
    /** Names the navigation for assistive technology. */
    label: string;
    /** The button that shows the pages on a phone. */
    toggleLabel: string;
    /** At the right: the person. */
    end: ReactNode;
}

/** The bar of every signed-in screen. On a phone its pages are behind a button. */
export function Navbar({ brand, context, pages, label, toggleLabel, end }: NavbarProps) {
    const list = useRef<HTMLUListElement>(null);
    const current = pages.find((page) => page.current)?.href;
    useLitLine(list, 'x', current);
    const [open, setOpen] = useState(false);
    const [shownFor, setShownFor] = useState(current);
    const id = useId();

    // Choosing a page closes the list.
    if (shownFor !== current) {
        setShownFor(current);
        setOpen(false);
    }

    return (
        <header
            className="navbar"
            data-open={open || undefined}
            onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
        >
            <div className="navbar-start">
                <Button
                    variant="ghost"
                    size="icon"
                    className="navbar-toggle"
                    aria-label={toggleLabel}
                    aria-expanded={open}
                    aria-controls={id}
                    onClick={() => setOpen(!open)}
                >
                    {open ? <X aria-hidden className="size-5" /> : <MenuIcon aria-hidden className="size-5" />}
                </Button>
                {brand}
                {context && <span aria-hidden className="navbar-divider" />}
                {context}
            </div>
            <nav id={id} aria-label={label} className="navbar-nav">
                <ul ref={list}>
                    {pages.map((page) => (
                        <li key={page.href}>
                            <Link
                                href={page.href}
                                aria-current={page.current ? 'page' : undefined}
                                onClick={() => setOpen(false)}
                            >
                                {page.label}
                            </Link>
                        </li>
                    ))}
                </ul>
            </nav>
            <div className="navbar-end">{end}</div>
        </header>
    );
}
