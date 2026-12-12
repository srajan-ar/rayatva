import { describe, expect, it } from 'vitest';
import { formatBytes, videoContentType } from './video-file';

describe('videoContentType', () => {
    it('accepts browser-provided video types', () => {
        expect(videoContentType({ name: 'a.mp4', type: 'video/mp4' })).toBe('video/mp4');
    });

    it('falls back to the extension when the browser gives no type', () => {
        expect(videoContentType({ name: 'Lesson 1.MKV', type: '' })).toBe('video/x-matroska');
        expect(videoContentType({ name: 'clip.mov', type: '' })).toBe('video/quicktime');
    });

    it('rejects non-video files', () => {
        expect(videoContentType({ name: 'notes.pdf', type: 'application/pdf' })).toBeNull();
        expect(videoContentType({ name: 'archive', type: '' })).toBeNull();
    });
});

describe('formatBytes', () => {
    it('formats sizes', () => {
        expect(formatBytes(500)).toBe('1 KB');
        expect(formatBytes(5 * 1024 ** 2)).toBe('5.0 MB');
        expect(formatBytes(30 * 1024 ** 3)).toBe('30.00 GB');
    });
});
