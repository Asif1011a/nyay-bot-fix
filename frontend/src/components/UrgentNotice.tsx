import { Phone } from 'lucide-react';
import type { Urgency } from '../lib/api';
import { t } from '../lib/i18n';

export const NOTICES: Record<Exclude<Urgency, 'none'>, { text: string; numbers: [string, string][] }> = {
  danger: { text: 'If you are in danger, get to a safe place and call now.', numbers: [['112', 'Emergency']] },
  domestic_violence: { text: 'If you are not safe, call now. You can sort out the legal side later.', numbers: [['112', 'Emergency'], ['181', 'Women’s helpline']] },
  cyber_fraud: { text: 'Call the cyber fraud line now. A quick report gives the best chance of stopping the money.', numbers: [['1930', 'Cyber fraud']] },
  child: { text: 'If a child is being hurt, call now.', numbers: [['112', 'Emergency'], ['1098', 'Childline']] },
};

export function UrgentNotice({ urgency }: { urgency: Urgency }) {
  if (urgency === 'none') return null;
  const { text, numbers } = NOTICES[urgency];
  return (
    <div role="alert" className="rise mt-8 max-w-[44rem] rounded-md border border-danger bg-danger-tint px-6 py-5">
      <p className="text-lg font-semibold">{t(text)}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {numbers.map(([number, name]) => (
          <a key={number} href={`tel:${number}`} className="inline-flex h-12 items-center gap-2.5 rounded-md bg-danger px-5 font-semibold text-surface">
            <Phone size={17} strokeWidth={2} aria-hidden="true" />
            {number}
            <span className="font-normal">{t(name)}</span>
          </a>
        ))}
      </div>
    </div>
  );
}
