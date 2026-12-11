import type { MyCourseDetail, MyLesson } from './api';

export type FlatLesson = MyLesson & { moduleTitle: string };

export function flattenLessons(course: MyCourseDetail): FlatLesson[] {
    return course.modules.flatMap((module) => module.lessons.map((lesson) => ({ ...lesson, moduleTitle: module.title })));
}

/** First lesson not yet completed, or the first lesson. */
export function resumeLesson(course: MyCourseDetail): FlatLesson | null {
    const lessons = flattenLessons(course);
    return lessons.find((lesson) => !lesson.progress?.completed) ?? lessons[0] ?? null;
}
