import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Joins class names, letting a later utility replace a conflicting earlier one. */
export function cn(...classes: ClassValue[]) {
    return twMerge(clsx(classes));
}
