import { useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';

export interface PublisherInfo {
  name: string;
  qualification: string;
  course: string;
  email: string;
}

const STORAGE_KEY = 'meridian_publisher_info';

const DEFAULT_PUBLISHER: PublisherInfo = {
  name: 'GEETHAIARJUN P',
  qualification: 'UG student studying in PKIET, Karikal Pondicherry',
  course: 'B.Tech - Information Technology',
  email: 'rolexroy201@gmail.com',
};

function loadPublisher(): PublisherInfo {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PUBLISHER;
    const parsed = JSON.parse(raw) as Partial<PublisherInfo>;
    return {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : DEFAULT_PUBLISHER.name,
      qualification:
        typeof parsed.qualification === 'string' && parsed.qualification.trim()
          ? parsed.qualification
          : DEFAULT_PUBLISHER.qualification,
      course:
        typeof parsed.course === 'string' && parsed.course.trim()
          ? parsed.course
          : DEFAULT_PUBLISHER.course,
      email:
        typeof parsed.email === 'string' && parsed.email.trim()
          ? parsed.email
          : DEFAULT_PUBLISHER.email,
    };
  } catch {
    return DEFAULT_PUBLISHER;
  }
}

export function PublisherCard() {
  const [publisher, setPublisher] = useState<PublisherInfo>(loadPublisher);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PublisherInfo>(publisher);

  function handleStartEdit() {
    setDraft(publisher);
    setEditing(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleaned: PublisherInfo = {
      name: draft.name.trim(),
      qualification: draft.qualification.trim(),
      course: draft.course.trim(),
      email: draft.email.trim(),
    };
    setPublisher(cleaned);
    setEditing(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // Ignore storage quota errors
    }
  }

  const inputClass =
    'w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 focus:border-sky-500 transition-colors';

  return (
    <section
      id="publisher"
      aria-label="Publisher details"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6"
    >
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Publisher Details
        </h2>
        {!editing && (
          <button
            type="button"
            onClick={handleStartEdit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            Edit Details
          </button>
        )}
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Publisher Name
              </span>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Enter full name"
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Qualification
              </span>
              <input
                type="text"
                value={draft.qualification}
                onChange={(e) => setDraft((prev) => ({ ...prev, qualification: e.target.value }))}
                placeholder="e.g. B.Sc, B.Tech, M.Sc"
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Course
              </span>
              <input
                type="text"
                value={draft.course}
                onChange={(e) => setDraft((prev) => ({ ...prev, course: e.target.value }))}
                placeholder="e.g. Computer Science"
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Email ID
              </span>
              <input
                type="email"
                value={draft.email}
                onChange={(e) => setDraft((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="name@example.com"
                className={inputClass}
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              Save
            </button>
          </div>
        </form>
      ) : (
        <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Publisher Name</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              {publisher.name || (
                <span className="text-slate-400 dark:text-slate-500 font-normal">Not specified</span>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Qualification</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              {publisher.qualification || (
                <span className="text-slate-400 dark:text-slate-500 font-normal">Not specified</span>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Course</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              {publisher.course || (
                <span className="text-slate-400 dark:text-slate-500 font-normal">Not specified</span>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Email ID</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
              {publisher.email ? (
                <a
                  href={`mailto:${publisher.email}`}
                  className="text-sky-700 dark:text-sky-400 hover:underline"
                >
                  {publisher.email}
                </a>
              ) : (
                <span className="text-slate-400 dark:text-slate-500 font-normal">Not specified</span>
              )}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}
