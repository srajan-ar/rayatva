import Link from 'next/link';
import type { MyCourseDetail } from '@/lib/learning/api';
import { formatDuration } from '@/lib/learning/format';

type Props = {
    course: MyCourseDetail;
    activeLessonId?: string;
    completedOverrides?: ReadonlySet<string>;
};

/** Module and lesson navigation with completion marks. */
export default function CourseOutline({ course, activeLessonId, completedOverrides }: Props) {
    return (
        <nav aria-label={`${course.title} lessons`}>
            <ol className="space-y-5">
                {course.modules.map((module, moduleIndex) => (
                    <li key={module.id}>
                        <p className="font-mono text-[10px] text-[#f15a24]">MODULE {String(moduleIndex + 1).padStart(2, '0')}</p>
                        <p className="mt-1 text-sm font-semibold uppercase tracking-[-0.01em]">{module.title}</p>
                        <ol className="mt-3 border-l border-white/10">
                            {module.lessons.map((lesson) => {
                                const active = lesson.id === activeLessonId;
                                const completed = lesson.progress?.completed || completedOverrides?.has(lesson.id);
                                return (
                                    <li key={lesson.id}>
                                        <Link
                                            href={`/learn/${course.id}/${lesson.id}`}
                                            aria-current={active ? 'page' : undefined}
                                            className={`-ml-px flex items-start justify-between gap-3 border-l py-2 pl-4 pr-2 text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#f15a24] ${
                                                active ? 'border-[#f15a24] text-[#f4eee8]' : 'border-transparent text-white/55 hover:text-white/85'
                                            }`}
                                        >
                                            <span className="flex items-start gap-3">
                                                <span
                                                    aria-label={completed ? 'Completed' : 'Not completed'}
                                                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${completed ? 'bg-[#f15a24]' : 'border border-white/30'}`}
                                                />
                                                <span>{lesson.title}</span>
                                            </span>
                                            <span className="shrink-0 font-mono text-[10px] text-white/35">
                                                {formatDuration(lesson.durationSeconds) ?? ''}
                                            </span>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ol>
                    </li>
                ))}
            </ol>
        </nav>
    );
}
