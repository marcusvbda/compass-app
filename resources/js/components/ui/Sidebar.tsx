import { Link } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import { useRef } from 'react';
import { useLitLine } from '@/components/ui/useLitLine';

export interface SidebarItem {
    href: string;
    label: string;
    icon: LucideIcon;
    /** What is chosen there now. */
    value?: string;
    current: boolean;
}

interface SidebarProps {
    title: string;
    /** Names the navigation for assistive technology. */
    label: string;
    groups: { name: string; items: SidebarItem[] }[];
}

/** The places of a page: a column beside it, icons alone on medium screens, a strip on a phone. */
export function Sidebar({ title, label, groups }: SidebarProps) {
    const list = useRef<HTMLDivElement>(null);
    const current = groups.flatMap((group) => group.items).find((item) => item.current)?.href;
    useLitLine(list, 'y', current);

    return (
        <aside className="sidebar">
            <p className="sidebar-title">{title}</p>
            <nav aria-label={label}>
                <div ref={list} className="sidebar-list">
                    {groups.map((group) => (
                        <section key={group.name}>
                            <h2>{group.name}</h2>
                            <ul>
                                {group.items.map(({ href, label: name, icon: Icon, value, current: here }) => (
                                    <li key={href}>
                                        <Link href={href} aria-current={here ? 'page' : undefined}>
                                            <Icon aria-hidden />
                                            <span className="sidebar-label">{name}</span>
                                            {value && <span className="sidebar-value">{value}</span>}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ))}
                </div>
            </nav>
        </aside>
    );
}
