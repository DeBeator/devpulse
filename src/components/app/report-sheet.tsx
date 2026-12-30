import ClientReportView from '@/components/client-report-view'
import type { ClientReportData } from '@/lib/demo/sample-data'
import { SectionMarker } from './section-marker'

export function ReportSheet({
  report,
  heading = 'Client preview',
  caption = 'Exact view shown to anyone with an active report link. Secret values, finding file paths, commit messages, and contributor emails are stripped.',
  isSample = false,
}: {
  report: ClientReportData
  heading?: string
  caption?: string
  isSample?: boolean
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <SectionMarker>{heading}</SectionMarker>
        <p className="text-xs text-muted-foreground leading-relaxed">
          {caption}
        </p>
      </div>
      <ClientReportView report={report} isSample={isSample} />
    </div>
  )
}
