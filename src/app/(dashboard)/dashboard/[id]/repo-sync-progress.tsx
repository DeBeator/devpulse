'use client'

import { useRouter } from 'next/navigation'
import { JobProgress } from '@/components/app/job-progress'

export default function RepoSyncProgress({
  repositoryId,
  initialActive = false,
}: {
  repositoryId: string
  initialActive?: boolean
}) {
  const router = useRouter()

  return (
    <JobProgress
      repositoryId={repositoryId}
      jobType="sync"
      initialActive={initialActive}
      listenToEvents
      onComplete={() => router.refresh()}
    />
  )
}
