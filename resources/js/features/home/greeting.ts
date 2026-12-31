/** Which greeting an hour of the day asks for. */
export function greetingAt(hour: number) {
    if (hour >= 5 && hour < 12) {
        return 'morning';
    }

    return hour >= 12 && hour < 18 ? 'afternoon' : 'evening';
}
