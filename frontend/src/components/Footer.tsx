import { t } from '../lib/i18n';
import { Tel } from './ui/controls';

export function Footer() {
  return (
    <footer className="mt-20 bg-night text-white md:mt-28">
      <div className="wrap flex flex-col gap-x-12 gap-y-3 py-10 md:flex-row md:justify-between">
        <p className="max-w-[60ch] text-[#c6cfec]">{t('Clearstand gives legal information. It is not a lawyer and does not replace one.')}</p>
        <p className="shrink-0">
          {t('Free legal aid')}: <Tel n="15100" />
        </p>
      </div>
    </footer>
  );
}
