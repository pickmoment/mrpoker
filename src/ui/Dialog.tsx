import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Dialog({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close?: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close?.()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close?.()
      }}
    >
      <div className="modal">
        <div className="modal-title">
          <h2>{title}</h2>
          {close && (
            <button className="icon" aria-label="닫기" onClick={close}>
              <X />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  )
}
