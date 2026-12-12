export const fieldClass =
    'mt-2 w-full border border-white/15 bg-transparent px-3 py-2 text-sm text-[#f4eee8] outline-none transition placeholder:text-white/25 focus:border-[#f15a24]';
export const labelClass = 'block text-[10px] uppercase tracking-[0.24em] text-white/50';

/** Turns empty form strings into null for optional API fields. */
export function optional(value: FormDataEntryValue | null): string | null {
    const text = typeof value === 'string' ? value.trim() : '';
    return text.length ? text : null;
}
