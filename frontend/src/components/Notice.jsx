// A small coloured message: kind = "error" | "ok" | "info" | "warn"
export default function Notice({ kind = 'info', children, onClose }) {
  if (!children) return null
  return (
    <div className={`notice notice-${kind}`} role={kind === 'error' || kind === 'warn' ? 'alert' : 'status'}>
      <span>{children}</span>
      {onClose && <button className="notice-x" aria-label="Dismiss" onClick={onClose}>×</button>}
    </div>
  )
}
