import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

interface CopyFieldProps {
  id: string;
  label: string;
  value: string;
  placeholder: string;
}

export function CopyField({ id, label, value, placeholder }: CopyFieldProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const inputEl = document.getElementById(id) as HTMLInputElement | null;
      if (inputEl) {
        inputEl.select();
        inputEl.setSelectionRange(0, 99999);
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    }
  };

  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="block text-xs font-medium text-slate-600 dark:text-slate-400"
      >
        {label}
      </label>
      <div className="flex items-center gap-2.5">
        <input
          id={id}
          type="text"
          readOnly
          value={value}
          placeholder={placeholder}
          onClick={(e) => {
            if (value) {
              e.currentTarget.select();
            }
          }}
          className="w-full min-w-0 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 transition-colors"
        />
        <button
          type="button"
          onClick={handleCopy}
          disabled={!value}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-45 disabled:pointer-events-none border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? (
            <>
              <Check
                className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span className="text-emerald-700 dark:text-emerald-400">
                Copiado
              </span>
            </>
          ) : (
            <>
              <Copy
                className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400"
                aria-hidden="true"
              />
              <span>Copiar</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
