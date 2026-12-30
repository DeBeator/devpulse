const FAQS = [
  {
    q: 'Can clients view a report without creating an account?',
    a: 'Yes. You create an expiring, revocable link per repository. Clients open the URL directly, and the page is marked noindex so search engines do not index it.',
  },
  {
    q: 'What does a client report hide?',
    a: 'Client reports never show secret values, file paths of security findings, commit messages, or contributor email addresses. They show the overall score, 5-week trend, completed items, and high-level open work.',
  },
  {
    q: 'Does DevPulse modify my client repositories?',
    a: 'No. The GitHub App requests read-only permissions only. It cannot push commits, edit files, or change repository settings.',
  },
  {
    q: 'What happens if a security scan hits the file limit?',
    a: 'DevPulse marks the scan as partial and shows why it was capped. Partial or failed scans never clear existing open findings.',
  },
  {
    q: 'Can I try it without connecting GitHub?',
    a: 'Yes. The public demo includes three sample client repositories with an interactive weekly fix list and client report preview, with no sign-in or database writes.',
  },
]

export default function FaqSection() {
  return (
    <section
      id="faq"
      className="bg-[#E9D9C9] dark:bg-[#211A17] paper-grain py-20 border-t border-[#2C1E18]/12 dark:border-[#F5ECE2]/12"
    >
      <div className="max-w-6xl mx-auto px-6 grid lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-4 space-y-3">
          <h2 className="font-serif text-4xl font-light tracking-[-0.025em] text-[#2C1E18] dark:text-[#F5ECE2]">
            Questions
          </h2>
          <p className="text-sm text-[#5E4B41] dark:text-[#B5A497] leading-relaxed">
            Plain answers on permissions, client reports, secret scanning, and data deletion.
          </p>
        </div>

        <div className="lg:col-span-8 border-t border-b border-[#2C1E18]/20 dark:border-[#F5ECE2]/20 divide-y divide-[#2C1E18]/15 dark:divide-[#F5ECE2]/15">
          {FAQS.map((item) => (
            <details key={item.q} className="group py-5" open={item.q.startsWith('Can clients')}>
              <summary className="cursor-pointer list-none flex items-center justify-between gap-4 text-base font-medium text-[#2C1E18] dark:text-[#F5ECE2]">
                <span>{item.q}</span>
                <span
                  aria-hidden="true"
                  className="font-mono text-sm text-[#6B574C] dark:text-[#B5A497] shrink-0 group-open:rotate-45 transition-transform"
                >
                  +
                </span>
              </summary>
              <p className="mt-2.5 text-sm text-[#5E4B41] dark:text-[#B5A497] leading-relaxed pr-6">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
