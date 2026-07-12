import * as React from 'react'
import { X } from 'lucide-react'

interface DialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: React.ReactNode
}

export function Dialog({ open, onOpenChange, children }: DialogProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 pointer-events-auto z-50"
        onClick={() => onOpenChange(false)}
      />
      
      {/* Dialog */}
      <div
        className="relative z-[60] bg-white rounded-[18px] border-[3px] border-[#283247] shadow-[8px_10px_0px_#283247] w-full max-w-md mx-4 overflow-hidden pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          className="absolute top-4 right-4 p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
          onClick={() => onOpenChange(false)}
        >
          <X size={20} />
        </button>
        {children}
      </div>
    </div>
  )
}

interface DialogContentProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string
}

export function DialogContent({ className, children, ...props }: DialogContentProps) {
  return (
    <div className={`p-6 ${className || ''}`} {...props}>
      {children}
    </div>
  )
}

interface DialogHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string
}

export function DialogHeader({ className, ...props }: DialogHeaderProps) {
  return (
    <div className={`mb-4 ${className || ''}`} {...props} />
  )
}

interface DialogTitleProps extends React.HTMLAttributes<HTMLHeadingElement> {
  className?: string
}

export function DialogTitle({ className, ...props }: DialogTitleProps) {
  return (
    <h2 className={`text-xl font-bold text-[#2F3A4F] ${className || ''}`} {...props} />
  )
}

interface DialogDescriptionProps extends React.HTMLAttributes<HTMLParagraphElement> {
  className?: string
}

export function DialogDescription({ className, ...props }: DialogDescriptionProps) {
  return (
    <p className={`text-sm text-gray-500 mt-1 ${className || ''}`} {...props} />
  )
}

interface DialogFooterProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string
}

export function DialogFooter({ className, ...props }: DialogFooterProps) {
  return (
    <div className={`flex gap-3 mt-6 pt-4 border-t-2 border-gray-100 ${className || ''}`} {...props} />
  )
}
