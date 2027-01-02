import { Search, X } from 'lucide-react';
import { type RefObject, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { maxSearch } from '@/features/projects/list/filters';

interface ListSearchProps {
    input: RefObject<HTMLInputElement | null>;
    text: string;
    onType: (text: string) => void;
    /** Empties the field, and closes it where it opened. */
    onClear: VoidFunction;
    searching: boolean;
    /** It has just opened in place of the title. */
    focused?: boolean;
}

export function ListSearch({ input, text, onType, onClear, searching, focused = false }: ListSearchProps) {
    const { t } = useTranslation();
    useEffect(() => {
        if (focused) {
            input.current?.focus();
        }
    }, [input, focused]);

    return (
        <search className="list-search" aria-busy={searching || undefined}>
            {searching ? <Spinner className="size-5" /> : <Search aria-hidden />}
            <input
                ref={input}
                type="text"
                aria-label={t('projects.search.label')}
                placeholder={t('projects.search.label')}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="search"
                maxLength={maxSearch}
                value={text}
                onChange={(event) => onType(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                        onClear();
                    }
                }}
            />
            {(text || focused) && (
                <Button variant="ghost" size="icon" aria-label={t('projects.search.clear')} onClick={onClear}>
                    <X aria-hidden />
                </Button>
            )}
        </search>
    );
}
