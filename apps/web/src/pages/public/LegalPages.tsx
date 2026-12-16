export function StaticInfoPage({
  title,
  subtitle,
  sections,
}: {
  title: string;
  subtitle: string;
  sections: Array<{ heading: string; body: string }>;
}) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-extrabold text-[#142B49] dark:text-white">{title}</h1>
      <p className="mt-2 text-base text-slate-600 dark:text-slate-400">{subtitle}</p>
      <div className="mt-8 space-y-6">
        {sections.map((s) => (
          <section
            key={s.heading}
            className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#152238]"
          >
            <h2 className="text-lg font-bold text-[#142B49] dark:text-white">{s.heading}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {s.body}
            </p>
          </section>
        ))}
      </div>
    </div>
  );
}
