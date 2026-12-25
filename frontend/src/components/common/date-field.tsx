'use client';

import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';

/**
 * A date field that reads day/month/year everywhere.
 *
 * The native `<input type="date">` renders its placeholder in the browser's own
 * locale, so an Arabic-first screen showed "mm/dd/yyyy" to anyone whose browser
 * was not set to Arabic. This field always shows dd/mm/yyyy, keeps the caret
 * moving with the slashes, and hands the form a plain ISO date (yyyy-mm-dd) -
 * the shape the API expects.
 */
function toDisplay(iso: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

function toIso(digits: string): string {
  if (digits.length !== 8) return '';
  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4));
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) return '';
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCDate() !== day || probe.getUTCMonth() !== month - 1) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function DateField({
  id,
  value,
  onChange,
  disabled,
  'aria-invalid': ariaInvalid,
}: {
  id?: string;
  value: string | null | undefined;
  onChange: (iso: string) => void;
  disabled?: boolean;
  'aria-invalid'?: boolean;
}) {
  const { t } = useI18n();
  const [text, setText] = useState(() => toDisplay(value));

  // Keep the field in step when the value arrives from the server (a loaded
  // profile, an edit form) without fighting the user mid-typing.
  useEffect(() => {
    setText((current) => (toIso(current.replace(/\D/g, '')) === (value ?? '') ? current : toDisplay(value)));
  }, [value]);

  return (
    <Input
      id={id}
      type="text"
      inputMode="numeric"
      dir="ltr"
      autoComplete="off"
      placeholder={t('fields.datePlaceholder')}
      maxLength={10}
      disabled={disabled}
      aria-invalid={ariaInvalid}
      value={text}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, '').slice(0, 8);
        const pretty = digits.replace(/^(\d{2})(\d)/, '$1/$2').replace(/^(\d{2}\/\d{2})(\d)/, '$1/$3');
        setText(pretty);
        onChange(toIso(digits));
      }}
    />
  );
}
