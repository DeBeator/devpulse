import type { FixTaskItem } from '@/lib/tasks/builder'
import type { ReportBranding } from '@/lib/branding/logo'

export interface ClientReportData {
  repositoryName: string
  generatedAt: string
  expiresAt?: string
  branding?: ReportBranding
  overallScore: number
  previousScore: number | null
  categories: Array<{
    label: string
    weight: number
    score: number | null
  }>
  trend: Array<{
    date: string
    score: number
  }>
  fixedThisPeriod: Array<{
    category: string
    title: string
  }>
  openItems: Array<{
    severity: 'critical' | 'high' | 'medium' | 'low'
    category: string
    summary: string
    deferred?: boolean
  }>
}

export interface DemoRepository {
  id: string
  full_name: string
  client: string
  description: string
  language: string
  last_synced_at: string
  overall: number
  previousOverall: number
  categories: {
    activity: number
    pull_requests: number
    issues: number
    security: number | null
    releases: number
    contributors: number
    documentation: number
  }
  tasks: FixTaskItem[]
  report: ClientReportData
}

export const DEMO_REPOSITORIES: DemoRepository[] = [
  {
    id: 'demo-northstar',
    full_name: 'northstar-commerce/storefront',
    client: 'Northstar Commerce',
    description: 'Next.js e-commerce storefront and checkout integration.',
    language: 'TypeScript',
    last_synced_at: '2026-12-29T08:15:00Z',
    overall: 74,
    previousOverall: 68,
    categories: {
      activity: 90,
      pull_requests: 65,
      issues: 70,
      security: 75,
      releases: 60,
      contributors: 85,
      documentation: 80,
    },
    tasks: [
      {
        id: 'demo-task-1',
        task_key: 'finding:src/lib/shipping.ts:28:api_key',
        severity: 'critical',
        category: 'security',
        title: 'Rotate and remove api key in shipping client',
        reason:
          'Vaultless flagged a hardcoded API key pattern at src/lib/shipping.ts:28. Rotate the key with the provider and move it to an environment variable.',
        score_impact: '-25 pts in Security (20% of overall score)',
        target_url: 'https://github.com/northstar-commerce/storefront/blob/main/src/lib/shipping.ts#L28',
        target_label: 'src/lib/shipping.ts:28',
        status: 'open',
      },
      {
        id: 'demo-task-2',
        task_key: 'stale-pr:142',
        severity: 'high',
        category: 'pull_requests',
        title: 'Review or close stale PR #142: Migrate webhook verification to v2',
        reason:
          'Open for 19 days without merge. Long-lived pull requests accumulate conflicts and block deployment.',
        score_impact: '-10 pts in Pull Requests (20% of overall score)',
        target_url: 'https://github.com/northstar-commerce/storefront/pull/142',
        target_label: 'PR #142',
        status: 'open',
      },
      {
        id: 'demo-task-3',
        task_key: 'stale-issue:89',
        severity: 'medium',
        category: 'issues',
        title: 'Triage stale issue #89: VAT invoice PDF missing postcode on UK orders',
        reason:
          'Open for 41 days with no resolution. Schedule into this week or close if superseded.',
        score_impact: '-5 pts in Issues (15% of overall score)',
        target_url: 'https://github.com/northstar-commerce/storefront/issues/89',
        target_label: 'Issue #89',
        status: 'open',
      },
      {
        id: 'demo-task-4',
        task_key: 'insight:releases:overdue',
        severity: 'medium',
        category: 'releases',
        title: 'Tag a production release',
        reason:
          'Last tagged release was 54 days ago despite 18 commits merged since then. Tagging releases gives the client a clear deployment log.',
        score_impact: '-20 pts in Releases (10% of overall score)',
        target_url: 'https://github.com/northstar-commerce/storefront/releases',
        target_label: 'Releases',
        status: 'open',
      },
    ],
    report: {
      repositoryName: 'northstar-commerce/storefront',
      generatedAt: '2026-12-29T09:00:00Z',
      expiresAt: '2027-01-12T09:00:00Z',
      overallScore: 74,
      previousScore: 68,
      categories: [
        { label: 'Activity', weight: 20, score: 90 },
        { label: 'Pull Requests', weight: 20, score: 65 },
        { label: 'Security', weight: 20, score: 75 },
        { label: 'Issues', weight: 15, score: 70 },
        { label: 'Releases', weight: 10, score: 60 },
        { label: 'Contributors', weight: 10, score: 85 },
        { label: 'Documentation', weight: 5, score: 80 },
      ],
      trend: [
        { date: 'Dec 1', score: 64 },
        { date: 'Dec 8', score: 66 },
        { date: 'Dec 15', score: 68 },
        { date: 'Dec 22', score: 71 },
        { date: 'Dec 29', score: 74 },
      ],
      fixedThisPeriod: [
        { category: 'Pull Requests', title: 'Merged 4 pending maintenance pull requests' },
        { category: 'Issues', title: 'Closed 3 checkout regression tickets' },
        { category: 'Documentation', title: 'Updated environment setup instructions' },
      ],
      openItems: [
        {
          severity: 'critical',
          category: 'Security',
          summary: '1 critical secret-scanning finding requires key rotation',
        },
        {
          severity: 'high',
          category: 'Pull Requests',
          summary: '1 pull request open longer than 14 days awaiting review',
        },
        {
          severity: 'medium',
          category: 'Releases',
          summary: 'No production release tagged in the last 30 days',
        },
      ],
    },
  },
  {
    id: 'demo-harbor',
    full_name: 'harbor-health/patient-portal',
    client: 'Harbor Health',
    description: 'Appointment booking and clinic intake web application.',
    language: 'TypeScript',
    last_synced_at: '2026-12-29T07:40:00Z',
    overall: 91,
    previousOverall: 88,
    categories: {
      activity: 95,
      pull_requests: 90,
      issues: 85,
      security: 100,
      releases: 100,
      contributors: 80,
      documentation: 80,
    },
    tasks: [
      {
        id: 'demo-task-5',
        task_key: 'unreviewed-pr:204',
        severity: 'low',
        category: 'pull_requests',
        title: 'Request review on PR #204: Add SMS reminder opt-out copy',
        reason: 'Open pull request has no review or approval yet.',
        score_impact: 'Keeps Pull Requests score at 90+ (20% of overall score)',
        target_url: 'https://github.com/harbor-health/patient-portal/pull/204',
        target_label: 'PR #204',
        status: 'open',
      },
    ],
    report: {
      repositoryName: 'harbor-health/patient-portal',
      generatedAt: '2026-12-29T09:00:00Z',
      expiresAt: '2027-01-12T09:00:00Z',
      overallScore: 91,
      previousScore: 88,
      categories: [
        { label: 'Activity', weight: 20, score: 95 },
        { label: 'Pull Requests', weight: 20, score: 90 },
        { label: 'Security', weight: 20, score: 100 },
        { label: 'Issues', weight: 15, score: 85 },
        { label: 'Releases', weight: 10, score: 100 },
        { label: 'Contributors', weight: 10, score: 80 },
        { label: 'Documentation', weight: 5, score: 80 },
      ],
      trend: [
        { date: 'Dec 1', score: 84 },
        { date: 'Dec 8', score: 86 },
        { date: 'Dec 15', score: 88 },
        { date: 'Dec 22', score: 90 },
        { date: 'Dec 29', score: 91 },
      ],
      fixedThisPeriod: [
        { category: 'Security', title: 'Completed full secret scan with 0 open findings' },
        { category: 'Releases', title: 'Published v2.14.0 production release' },
      ],
      openItems: [
        {
          severity: 'low',
          category: 'Pull Requests',
          summary: '1 recent pull request awaiting code review',
        },
      ],
    },
  },
  {
    id: 'demo-ridge',
    full_name: 'ridge-logistics/dispatch-api',
    client: 'Ridge Logistics',
    description: 'Node.js webhook and route-dispatch API service.',
    language: 'JavaScript',
    last_synced_at: '2026-12-28T22:10:00Z',
    overall: 58,
    previousOverall: 61,
    categories: {
      activity: 60,
      pull_requests: 55,
      issues: 65,
      security: null,
      releases: 40,
      contributors: 70,
      documentation: 20,
    },
    tasks: [
      {
        id: 'demo-task-6',
        task_key: 'stale-pr:31',
        severity: 'high',
        category: 'pull_requests',
        title: 'Review or close stale PR #31: Retry failed carrier webhooks',
        reason: 'Open for 34 days. Stale pull requests reduce delivery velocity and score.',
        score_impact: '-10 pts in Pull Requests (25% effective weight while unscanned)',
        target_url: 'https://github.com/ridge-logistics/dispatch-api/pull/31',
        target_label: 'PR #31',
        status: 'open',
      },
      {
        id: 'demo-task-7',
        task_key: 'docs:missing-readme',
        severity: 'medium',
        category: 'documentation',
        title: 'Add a README.md to the repository root',
        reason: 'No README file found. Add local setup and deployment steps for client handoff.',
        score_impact: '-60 pts in Documentation (6.25% effective weight while unscanned)',
        target_url: 'https://github.com/ridge-logistics/dispatch-api',
        target_label: 'ridge-logistics/dispatch-api',
        status: 'open',
      },
    ],
    report: {
      repositoryName: 'ridge-logistics/dispatch-api',
      generatedAt: '2026-12-29T09:00:00Z',
      expiresAt: '2027-01-12T09:00:00Z',
      overallScore: 58,
      previousScore: 61,
      categories: [
        { label: 'Activity', weight: 20, score: 60 },
        { label: 'Pull Requests', weight: 20, score: 55 },
        { label: 'Security', weight: 20, score: null },
        { label: 'Issues', weight: 15, score: 65 },
        { label: 'Releases', weight: 10, score: 40 },
        { label: 'Contributors', weight: 10, score: 70 },
        { label: 'Documentation', weight: 5, score: 20 },
      ],
      trend: [
        { date: 'Dec 1', score: 65 },
        { date: 'Dec 8', score: 63 },
        { date: 'Dec 15', score: 61 },
        { date: 'Dec 22', score: 59 },
        { date: 'Dec 29', score: 58 },
      ],
      fixedThisPeriod: [
        { category: 'Issues', title: 'Resolved 2 carrier timeout bug reports' },
      ],
      openItems: [
        {
          severity: 'high',
          category: 'Pull Requests',
          summary: '1 pull request open longer than 30 days',
        },
        {
          severity: 'medium',
          category: 'Documentation',
          summary: 'Repository is missing a root README file',
        },
        {
          severity: 'medium',
          category: 'Security',
          summary: 'No completed security scan yet (remaining categories reweighted)',
        },
      ],
    },
  },
]
