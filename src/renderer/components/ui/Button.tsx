import * as React from 'react'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'outline' | 'ghost'
  size?: 'sm' | 'md' | 'lg'
  className?: string
  children: React.ReactNode
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const baseClasses = 'inline-flex items-center justify-center gap-2 font-semibold transition-all border-2 border-[#283247] cursor-pointer select-none'
  
  const variantClasses = {
    primary: 'bg-[#24C865] text-white shadow-[3px_4px_0px_#283247] hover:bg-[#1EA957] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_5px_0px_#283247] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[1px_2px_0px_#283247]',
    secondary: 'bg-white text-[#2F3A4F] shadow-[3px_4px_0px_#283247] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_5px_0px_#283247] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[1px_2px_0px_#283247]',
    danger: 'bg-red-500 text-white shadow-[3px_4px_0px_#283247] hover:bg-red-600 hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_5px_0px_#283247] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[1px_2px_0px_#283247]',
    outline: 'bg-transparent text-[#2F3A4F] border-2 border-[#283247] hover:bg-gray-100',
    ghost: 'bg-transparent text-[#2F3A4F] border-transparent shadow-none hover:bg-gray-100'
  }
  
  const sizeClasses = {
    sm: 'px-3 py-1.5 text-xs rounded-lg',
    md: 'px-5 py-2.5 text-sm rounded-xl',
    lg: 'px-6 py-3 text-base rounded-xl'
  }

  return (
    <button
      className={`${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className || ''}`}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  )
}
