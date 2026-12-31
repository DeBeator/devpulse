import { ImageResponse } from 'next/og'

export const alt = 'DevPulse — Know what to fix in every client repo'
export const size = {
  width: 1200,
  height: 630,
}
export const contentType = 'image/png'

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: '#FAFBFC',
          color: '#14202B',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid #D8E0E8',
            paddingBottom: '24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <svg
              width="30"
              height="30"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <circle cx="8" cy="12" r="5" fill="#2C1E18" />
              <path
                d="M16 5a7 7 0 0 1 0 14"
                stroke="#2C1E18"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx="15" cy="12" r="2" fill="#E9673B" />
            </svg>
            <span style={{ fontSize: '28px', fontWeight: 700 }}>DevPulse</span>
          </div>
          <span style={{ fontSize: '20px', color: '#4A5968' }}>
            Repository maintenance reports
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ fontSize: '60px', fontWeight: 700, lineHeight: 1.08 }}>
            Know what to fix in every client repo.
          </div>
          <div style={{ fontSize: '26px', color: '#4A5968', maxWidth: '860px' }}>
            Weekly fix lists, secret scanning, and shareable client reports for freelancers and small agencies.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: '32px',
            borderTop: '1px solid #D8E0E8',
            paddingTop: '24px',
            fontSize: '20px',
          }}
        >
          <span style={{ color: '#2447D8', fontWeight: 600 }}>Read-only GitHub App</span>
          <span style={{ color: '#1D7A4C', fontWeight: 600 }}>Deterministic health score</span>
          <span style={{ color: '#4A5968' }}>Redacted client reports</span>
        </div>
      </div>
    ),
    { ...size }
  )
}
