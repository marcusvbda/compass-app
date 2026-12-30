import type ptBR from '../i18n/pt-BR.json';

declare module 'i18next' {
    interface CustomTypeOptions {
        resources: { translation: typeof ptBR };
    }
}
