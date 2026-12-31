import type { DayEntry } from '@/features/home/briefing';

/** Where the first entry stands on the line, and how much of it they all share, in percent. */
const start = 3;
const length = 97.5;
/** Kept free between the light and the entry after it, for the time below the light. */
const margin = 5;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/**
 * Splits the day at `now`, and places its entries along the line. They are
 * evenly apart, so that their texts never touch, and the light has a place of
 * its own among them, which it crosses as the time between its neighbors goes by.
 */
export function placeDay(day: DayEntry[], now: number) {
    const time = (entry: DayEntry) => Date.parse(entry.at);
    const isPast = (entry: DayEntry) => entry.done || time(entry) <= now;
    const past = day.filter(isPast);
    const next = day.filter((entry) => !isPast(entry));

    const since = past.length > 0 ? time(past[past.length - 1]) : new Date(now).setHours(0, 0, 0, 0);
    const until = next.length > 0 ? time(next[0]) : new Date(now).setHours(24, 0, 0, 0);
    const progress = clamp((now - since) / Math.max(1, until - since));

    const step = length / (day.length + 1);
    const place = (index: number) => start + index * step;

    return {
        step,
        /** How far the light is from the entry before it to the one after it, from 0 to 1. */
        progress,
        light: place(past.length) + progress * (step - margin),
        past: past.map((entry, index) => ({ ...entry, place: place(index) })),
        next: next.map((entry, index) => ({ ...entry, place: place(past.length + 1 + index) })),
    };
}
