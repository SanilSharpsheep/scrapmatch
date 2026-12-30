import { useEffect, useId, useRef, type ReactNode } from 'react'

/**
 * Built on the browser's own <dialog>, which keeps focus inside, closes on
 * Escape and blocks the page behind it. We hand focus back when it closes.
 */
export function Dialog({ title, onClose, children, wide }: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const opener = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className={`dialog ${wide ? 'dialog-wide' : ''}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Backing out of the photo picker sends the same event up from the file input. That should not close the form.
        if (event.target !== ref.current) return
        event.preventDefault()
        onClose()
      }}
      onClose={() => {
        // Some browsers force a close on a second Escape. Keep React in step.
        if (!ref.current?.open) onClose()
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  )
}
