import { ImageResponse } from 'next/og'

export const size = {
  width: 180,
  height: 180,
}
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: '#FFF4E8',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <svg
          width="126"
          height="126"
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
      </div>
    ),
    { ...size }
  )
}
