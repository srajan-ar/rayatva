/** Content types the backend accepts for lesson videos (Cloudflare Stream also validates). */
const EXTENSION_TYPES: Record<string, string> = {
    mp4: 'video/mp4',
    m4v: 'video/mp4',
    mov: 'video/quicktime',
    mkv: 'video/x-matroska',
    webm: 'video/webm',
    avi: 'video/x-msvideo',
    flv: 'video/x-flv',
    mpg: 'video/mpeg',
    mpeg: 'video/mpeg',
    ts: 'video/mp2t',
    '3gp': 'video/3gpp',
};

const ALLOWED = new Set(Object.values(EXTENSION_TYPES));

/** Cloudflare Stream's documented maximum file size. */
export const MAX_VIDEO_BYTES = 30 * 1024 * 1024 * 1024;

/** Resolves an accepted content type, falling back to the extension when the browser gives none. */
export function videoContentType(file: { name: string; type: string }): string | null {
    if (ALLOWED.has(file.type)) return file.type;
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    return EXTENSION_TYPES[extension] ?? null;
}

export function formatBytes(bytes: number): string {
    if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
    if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
    return `${Math.ceil(bytes / 1024)} KB`;
}
