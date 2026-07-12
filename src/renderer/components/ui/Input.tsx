import * as React from 'react'

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  className?: string
}

export function Input({ className, ...props }: InputProps) {
  return (
    <input
      className={`w-full px-4 py-2.5 text-sm font-medium bg-white text-[#2F3A4F] border-2 border-[#283247] rounded-xl placeholder:text-gray-400 transition-all focus:outline-none focus:border-[#24C865] focus:ring-2 focus:ring-[#24C865]/20 ${className || ''}`}
      {...props}
    />
  )
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  className?: string
}

export function Textarea({ className, ...props }: TextareaProps) {
  return (
    <textarea
      className={`w-full px-4 py-2.5 text-sm font-medium bg-white text-[#2F3A4F] border-2 border-[#283247] rounded-xl placeholder:text-gray-400 transition-all resize-none focus:outline-none focus:border-[#24C865] focus:ring-2 focus:ring-[#24C865]/20 ${className || ''}`}
      {...props}
    />
  )
}
