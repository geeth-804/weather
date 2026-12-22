const PUBLISHER = {
  name: 'GEETHAIARJUN P',
  qualification: 'UG student studying in PKIET, Karikal Pondicherry',
  course: 'B.Tech - Information Technology',
  email: 'rolexroy201@gmail.com',
};

export function PublisherCard() {
  return (
    <section
      id="publisher"
      aria-label="Publisher details"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6"
    >
      <div className="pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Publisher Details
        </h2>
      </div>

      <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4">
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Publisher Name</dt>
          <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
            {PUBLISHER.name}
          </dd>
        </div>

        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Qualification</dt>
          <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
            {PUBLISHER.qualification}
          </dd>
        </div>

        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Course</dt>
          <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
            {PUBLISHER.course}
          </dd>
        </div>

        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Email ID</dt>
          <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
            <a
              href={`mailto:${PUBLISHER.email}`}
              className="text-sky-700 dark:text-sky-400 hover:underline"
            >
              {PUBLISHER.email}
            </a>
          </dd>
        </div>
      </dl>
    </section>
  );
}
