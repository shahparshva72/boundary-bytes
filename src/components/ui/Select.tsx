'use client';

import dynamic from 'next/dynamic';
import { neoBrutalistStyles } from './selectStyles';

const ReactSelect = dynamic(() => import('react-select'), { ssr: false });

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  options: SelectOption[];
  value: SelectOption | null;
  onChange: (newValue: SelectOption | null) => void;
  placeholder?: string;
  isSearchable?: boolean;
  isClearable?: boolean;
  isDisabled?: boolean;
  isLoading?: boolean;
  className?: string;
  id?: string;
  instanceId?: string;
  inputId?: string;
  'aria-label'?: string;
}

function Select({
  options,
  value,
  onChange,
  placeholder,
  isSearchable = true,
  isClearable = false,
  isDisabled = false,
  isLoading = false,
  className = '',
  id,
  instanceId,
  inputId,
  'aria-label': ariaLabel,
}: SelectProps) {
  const handleChange = (newValue: unknown) => {
    onChange(newValue as SelectOption | null);
  };

  return (
    <div className={className}>
      <ReactSelect
        options={options}
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
        isSearchable={isSearchable}
        isClearable={isClearable}
        isDisabled={isDisabled}
        isLoading={isLoading}
        id={id}
        instanceId={instanceId}
        inputId={inputId}
        aria-label={ariaLabel}
        styles={neoBrutalistStyles}
        menuPortalTarget={typeof window !== 'undefined' ? document.body : undefined}
        menuPosition="fixed"
      />
    </div>
  );
}

export { Select };
export type { SelectProps };
