import { pressableStyles } from './pressableStyles'

const variants = {
  primary: 'bg-[var(--fh-yellow)] text-[var(--fh-black)]',
  secondary: 'bg-[var(--fh-blue)] text-white',
  accent: 'bg-[var(--fh-coral)] text-[var(--fh-black)]',
  success: 'bg-green-400 text-[var(--fh-black)]',
  danger: 'bg-red-600 text-white',
  neutral: 'bg-white text-[var(--fh-black)]',
}

export default function Button({
  children,
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      className={`
        ${pressableStyles}
        cursor-pointer
        rounded-[var(--fh-radius)]
        border-[3px] border-[var(--fh-black)]
        px-5 py-3
        text-sm font-black
        disabled:cursor-not-allowed
        disabled:opacity-50
        disabled:hover:translate-x-0
        disabled:hover:translate-y-0
        disabled:active:translate-x-0
        disabled:active:translate-y-0
        ${variants[variant] ?? variants.primary}
        ${className}
      `}
      {...props}
    >
      {children}
    </button>
  )
}