# RAYATVA - Multi-Dimensional Growth Company

## Web

Next.js site for RAYATVA, including the learning platform pages.

### Environment

Copy `.env.example` to `.env.local`:

- `NEXT_PUBLIC_API_URL`: backend base URL.
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: Supabase Auth for student sign-in. Use the **publishable** key only. Never put secret or service keys, or any Cloudflare value, in `NEXT_PUBLIC_*` variables. Without these, the learning pages show a "sign-in not available yet" state.

### Learning routes

| Route | Purpose |
| --- | --- |
| `/courses` | Published course catalogue |
| `/courses/[slug]` | Course details and curriculum. Enrolment is by enquiry; no checkout exists. |
| `/login` | Sign in or create an account (Supabase Auth) |
| `/learn` | The student's active courses and progress |
| `/learn/[courseId]` | Course outline and "continue" link |
| `/learn/[courseId]/[lessonId]` | Lesson player, outline, previous/next and progress |
| `/admin/courses` | Course studio (ADMIN role): list and create courses |
| `/admin/courses/[courseId]` | Edit course details, modules and lessons; resumable video upload direct to Cloudflare (tus); publish; grant access |

The backend makes every access decision. Video plays from short-lived signed Cloudflare Stream HLS URLs through the native `<video>` element (Safari) or `hls.js`.

### Commands

- `npm run dev`: development server
- `npm run build`: production build
- `npm run lint`: lint (6 existing `<img>` warnings remain in the landing pages)
- `npm test`: Vitest unit tests for the learning helpers in `lib/learning/`
