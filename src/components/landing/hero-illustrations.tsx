export function NotebookStamp({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 56 64"
      fill="none"
      aria-hidden="true"
      className={`inline-block align-middle ${className}`}
    >
      <rect
        x="6"
        y="4"
        width="44"
        height="56"
        rx="4"
        fill="#E9673B"
        transform="rotate(4 28 32)"
      />
      <rect
        x="14"
        y="12"
        width="28"
        height="14"
        rx="2"
        fill="#FFF4E8"
        transform="rotate(4 28 19)"
      />
      <path
        d="M19 19h16M10 16h5M10 26h5M10 36h5M10 46h5"
        stroke="#2C1E18"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function ScanShieldStamp({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 56"
      fill="none"
      aria-hidden="true"
      className={`inline-block align-middle ${className}`}
    >
      <path
        d="M10 30L56 8L40 48L28 34L10 30Z"
        fill="#E575A8"
        stroke="#2C1E18"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M28 34L56 8"
        stroke="#2C1E18"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M4 44L16 38M10 50L22 44"
        stroke="#2C1E18"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function ChecklistStamp({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 60 60"
      fill="none"
      aria-hidden="true"
      className={`inline-block align-middle ${className}`}
    >
      <rect
        x="8"
        y="6"
        width="44"
        height="48"
        rx="3"
        fill="#E5D21A"
        transform="rotate(5 30 30)"
      />
      <path
        d="M18 20l4 4 6-7M33 21h12M18 33l4 4 6-7M33 34h12M20 45h22"
        stroke="#2C1E18"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function ScoreGaugeStamp({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 60 60"
      fill="none"
      aria-hidden="true"
      className={`inline-block align-middle ${className}`}
    >
      <rect
        x="6"
        y="6"
        width="48"
        height="48"
        rx="4"
        fill="#3D55C9"
        transform="rotate(-3 30 30)"
      />
      <circle cx="30" cy="30" r="16" fill="#E5D21A" />
      <path d="M30 30L30 14A16 16 0 0 1 46 30Z" fill="#FFF4E8" />
      <path d="M30 30L46 30A16 16 0 0 1 30 46Z" fill="#2C1E18" />
    </svg>
  )
}

export function CurvedExploreArrow({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 44"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M6 4C22 6 30 18 24 38"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M19 32L24 39L31 34"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function DevPulseLogoMark({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="8" cy="12" r="5" fill="currentColor" />
      <path
        d="M16 5a7 7 0 0 1 0 14"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="15" cy="12" r="2" fill="#E9673B" />
    </svg>
  )
}

export function FooterEditorialGraphic({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 210"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Back rose folder/report flap */}
      <path
        d="M10 38H210L192 145H10V38Z"
        fill="#E575A8"
        stroke="#2C1E18"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M10 38L108 106L210 38"
        stroke="#2C1E18"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Middle yellow ledger sheet */}
      <rect
        x="10"
        y="108"
        width="180"
        height="72"
        fill="#E5D21A"
        stroke="#2C1E18"
        strokeWidth="2"
      />
      <path
        d="M28 130H116M28 148H86"
        stroke="#2C1E18"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Foreground warm cream report card */}
      <path
        d="M84 94H244L216 196H56L84 94Z"
        fill="#FFF4E8"
        stroke="#2C1E18"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle
        cx="152"
        cy="145"
        r="16"
        fill="#117A37"
        stroke="#2C1E18"
        strokeWidth="2"
      />
      {/* Motion lines */}
      <path
        d="M256 124H296M248 144H306M242 164H284"
        stroke="#2C1E18"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  )
}
