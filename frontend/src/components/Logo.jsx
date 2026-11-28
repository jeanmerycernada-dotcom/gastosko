export default function Logo({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="currentColor" />
      <circle cx="16" cy="16" r="9.5" fill="none" stroke="#f2b53d" strokeWidth="2" />
      <path d="M16 10v12M19 12.5c-.8-1-2-1.5-3-1.5-1.7 0-3 .9-3 2.3 0 3.2 6 1.6 6 4.6 0 1.4-1.3 2.4-3 2.4-1.3 0-2.5-.6-3.3-1.7"
        fill="none" stroke="#f2b53d" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
