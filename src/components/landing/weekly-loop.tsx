const STEPS = [
  {
    number: '01',
    title: 'Connect',
    body: 'Install the read-only GitHub App on the repositories you maintain. DevPulse syncs commits, pull requests, issues, releases, and contributors in background batches.',
  },
  {
    number: '02',
    title: 'Review the fix list',
    body: 'Open one prioritized list per repo. Every score deduction, stale PR, stale issue, and Vaultless secret finding links straight to the PR, issue, or file line.',
  },
  {
    number: '03',
    title: 'Send the report',
    body: 'Generate an expiring, revocable link for your client. It shows the score, 5-week trend, completed items, and open work with private details stripped out.',
  },
]

export default function WeeklyLoopSection() {
  return (
    <section className="border-t border-border py-14">
      <div className="max-w-6xl mx-auto px-6">
        <h2 className="text-2xl font-semibold tracking-tight mb-8">
          The weekly loop
        </h2>
        <div className="grid md:grid-cols-3 border-t border-b border-border divide-y md:divide-y-0 md:divide-x divide-border">
          {STEPS.map((step) => (
            <div key={step.number} className="py-6 md:px-6 first:md:pl-0 last:md:pr-0 space-y-2">
              <p className="text-xs font-mono text-muted-foreground">{step.number}</p>
              <h3 className="text-base font-semibold">{step.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {step.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
