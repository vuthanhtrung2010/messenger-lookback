export type Counts = { sent: number; received: number; other: number };
export type Activity = Record<string, Counts>;

export type Message = {
    sender: string;
    timestamp: number;
    text: string | null;
    kind: string;
    isUnsent: boolean;
    images: number;
};

export type Conversation = {
    id: number;
    name: string;
    participants: string[];
    counts: Counts;
    activity: Activity;
    first: Message | null;
    last: number | null;
    activeDays: number;
};

export type Archive = {
    owner: string | null;
    conversations: Conversation[];
    totals: Counts;
    activity: Activity;
    first: number | null;
    last: number | null;
    activeDays: number;
};

export const number = new Intl.NumberFormat('en-US');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const dateFormatter = new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeZone: 'Asia/Bangkok',
});
const timeFormatter = new Intl.DateTimeFormat('en-GB', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Bangkok',
});
const monthFormatter = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

export const count = (value: number) => number.format(value);
export const compactCount = (value: number) => compact.format(value);
export const date = (value: number) => dateFormatter.format(value);
export const time = (value: number) => timeFormatter.format(value);
export const total = ({ sent, received, other }: Counts) => sent + received + other;
export const searchable = (value: string) =>
    value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd').trim();

export function initials(name: string) {
    const words = name.trim().split(/\s+/);
    return [words[0], ...(words.length > 1 ? words.slice(-1) : [])]
        .map((word) => Array.from(word)[0] ?? '')
        .join('')
        .toLocaleUpperCase();
}

export function months(activity: Activity) {
    const keys = Object.keys(activity).sort();
    if (keys.length === 0) return [];

    const cursor = new Date(keys[0] + '-01T00:00:00Z');
    const result = [];
    while (cursor.toISOString().slice(0, 7) <= keys[keys.length - 1]) {
        const key = cursor.toISOString().slice(0, 7);
        result.push({
            key,
            label: monthFormatter.format(cursor),
            counts: activity[key] ?? { sent: 0, received: 0, other: 0 },
        });
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return result;
}
