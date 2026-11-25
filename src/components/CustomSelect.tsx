import { Check, ChevronDown } from 'lucide-react'
import { Select } from 'radix-ui'

export type SelectOption = {
  value: string
  label: string
  disabled?: boolean
}

type CustomSelectProps = {
  value: string
  onValueChange: (value: string) => void
  options: SelectOption[]
  ariaLabel: string
  placeholder?: string
  className?: string
  disabled?: boolean
  name?: string
}

export function CustomSelect({ value, onValueChange, options, ariaLabel, placeholder = 'Choose an option', className = '', disabled = false, name }: CustomSelectProps) {
  return (
    <Select.Root value={value || undefined} onValueChange={onValueChange} disabled={disabled} name={name}>
      <Select.Trigger className={`custom-select-trigger ${className}`} aria-label={ariaLabel}>
        <Select.Value placeholder={placeholder} />
        <Select.Icon className="custom-select-icon"><ChevronDown size={18} strokeWidth={2} aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="custom-select-content" position="popper" sideOffset={6} collisionPadding={12}>
          <Select.Viewport className="custom-select-viewport">
            {options.length ? options.map((option) => (
              <Select.Item className="custom-select-item" key={option.value} value={option.value} disabled={option.disabled} textValue={option.label}>
                <Select.ItemText>{option.label}</Select.ItemText>
                <Select.ItemIndicator className="custom-select-indicator"><Check size={16} strokeWidth={2.5} aria-hidden="true" /></Select.ItemIndicator>
              </Select.Item>
            )) : <div className="custom-select-empty">No options available</div>}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}
