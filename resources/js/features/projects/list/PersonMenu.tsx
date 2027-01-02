import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import type { AnchorProps } from '@/components/ui/GlassAnchor';
import { Menu, MenuChoice, MenuChoices } from '@/components/ui/Menu';
import type { Person } from '@/features/projects/list/projects';

interface PersonMenuProps {
    trigger: ReactElement<AnchorProps>;
    people: Person[];
    chosen: number;
    onChoose: (person: number) => void;
}

/** Who the list can be narrowed to. Loaded with its first press. */
export function PersonMenu({ trigger, people, chosen, onChoose }: PersonMenuProps) {
    const { t } = useTranslation();

    return (
        <Menu trigger={trigger} label={t('projects.filter.personHint')} defaultOpen>
            <div className="max-h-[min(22rem,60dvh)] overflow-y-auto overscroll-contain">
                <MenuChoices value={String(chosen)} onChange={(person) => onChoose(Number(person))}>
                    <MenuChoice value="0">{t('projects.filter.everyone')}</MenuChoice>
                    {people.map((person) => (
                        <MenuChoice key={person.id} value={String(person.id)}>
                            <Avatar
                                name={person.name}
                                seed={String(person.id)}
                                color={person.avatarColor}
                                photo={person.avatarUrl}
                                className="size-7 text-[0.6875rem]"
                            />
                            <span className="min-w-0 truncate">{person.you ? t('board.you') : person.name}</span>
                        </MenuChoice>
                    ))}
                </MenuChoices>
            </div>
        </Menu>
    );
}
