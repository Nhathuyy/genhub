import * as React from 'react'

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string
}

export function Card({ className, ...props }: CardProps) {
  return (
    <div
      className={`bg-white rounded-[18px] border-[3px] border-[#283247] shadow-[4px_5px_0px_#283247] ${className || ''}`}
      {...props}
    />
  )
}

interface CardHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string
}

export function CardHeader({ className, ...props }: CardHeaderProps) {
  return (
    <div
      className={`px-6 py-4 border-b-2 border-gray-100 ${className || ''}`}
      {...props}
    />
  )
}

interface CardTitleProps extends React.HTMLAttributes<HTMLHeadingElement> {
  className?: string
}

export function CardTitle({ className, ...props }: CardTitleProps) {
  return (
    <h3
      className={`text-lg font-bold text-[#2F3A4F] ${className || ''}`}
      {...props}
    />
  )
}

interface CardDescriptionProps extends React.HTMLAttributes<HTMLParagraphElement> {
  className?: string
}

export function CardDescription({ className, ...props }: CardDescriptionProps) {
  return (
    <p
      className={`text-sm text-gray-500 mt-1 ${className || ''}`}
      {...props}
    />
  )
}

interface CardContentProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string
}

export function CardContent({ className, ...props }: CardContentProps) {
  return (
    <div className={`px-6 py-4 ${className || ''}`} {...props} />
  )
}

interface CardFooterProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string
}

export function CardFooter({ className, ...props }: CardFooterProps) {
  return (
    <div
      className={`px-6 py-4 border-t-2 border-gray-100 ${className || ''}`}
      {...props}
    />
  )
}
