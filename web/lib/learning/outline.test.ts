import { describe, expect, it } from 'vitest';
import type { MyCourseDetail, MyLesson } from './api';
import { flattenLessons, resumeLesson } from './outline';

function lesson(id: string, completed: boolean | null): MyLesson {
    return {
        id,
        title: id,
        description: null,
        position: 0,
        type: 'VIDEO',
        durationSeconds: 60,
        videoReady: true,
        progress: completed === null ? null : { positionSeconds: 0, completed },
    };
}

function course(modules: MyLesson[][]): MyCourseDetail {
    return {
        id: 'c1',
        slug: 'c',
        title: 'Course',
        shortDescription: null,
        description: null,
        thumbnailUrl: null,
        price: null,
        modules: modules.map((lessons, index) => ({ id: `m${index}`, title: `Module ${index}`, description: null, position: index, lessons })),
    };
}

describe('outline helpers', () => {
    it('flattens lessons across modules in order with module titles', () => {
        const flat = flattenLessons(course([[lesson('a', null)], [lesson('b', null), lesson('c', null)]]));
        expect(flat.map((item) => item.id)).toEqual(['a', 'b', 'c']);
        expect(flat[1].moduleTitle).toBe('Module 1');
    });

    it('resumes at the first incomplete lesson', () => {
        expect(resumeLesson(course([[lesson('a', true)], [lesson('b', false), lesson('c', null)]]))?.id).toBe('b');
    });

    it('returns the first lesson when everything is complete, or null when empty', () => {
        expect(resumeLesson(course([[lesson('a', true), lesson('b', true)]]))?.id).toBe('a');
        expect(resumeLesson(course([]))).toBeNull();
    });
});
