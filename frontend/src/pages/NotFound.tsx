import { Link } from 'react-router';
import { primary } from '../components/ui/controls';
import { t } from '../lib/i18n';

export default function NotFound() {
  return (
    <section className="wrap py-16 md:py-24">
      <h1 className="display text-4xl md:text-5xl">{t('Page not found')}</h1>
      <p className="mt-5 max-w-[52ch] text-lg text-soft">{t('This address does not match any page.')}</p>
      <Link to="/" className={`${primary} mt-8`}>{t('Back to home')}</Link>
    </section>
  );
}
