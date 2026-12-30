import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import ptBR from './pt-BR.json';

export const defaultLocale = 'pt-BR';

void i18next.use(initReactI18next).init({
    lng: defaultLocale,
    fallbackLng: defaultLocale,
    resources: { [defaultLocale]: { translation: ptBR } },
    interpolation: { escapeValue: false },
    initAsync: false,
});

export default i18next;
