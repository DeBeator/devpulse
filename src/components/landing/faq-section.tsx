const FAQS = [
  {
    q: 'Can clients view a report without creating an account?',
    a: 'Yes. You create an expiring, revocable link per repository. Clients open the URL directly. The page is marked noindex so search engines do not index it.',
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
    <section className="border-t border-border py-14">
      <div className="max-w-6xl mx-auto px-6">
        <h2 className="text-2xl font-semibold tracking-tight mb-8">
          Questions
        </h2>
        <div className="border-t border-b border-border divide-y divide-border max-w-3xl">
          {FAQS.map((item) => (
            <div key={item.q} className="py-5 space-y-1.5">
              <h3 className="text-sm font-semibold">{item.q}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
