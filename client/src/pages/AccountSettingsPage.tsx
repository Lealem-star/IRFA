import React from 'react';
import { ProfileModal } from '../components/profile/ProfileModal';
import { useLanguage } from '../context/LanguageContext';

export const AccountSettingsPage: React.FC = () => {
  const { language, setLanguage, t } = useLanguage();
  const [isSavingLanguage, setIsSavingLanguage] = React.useState(false);
  const [languageError, setLanguageError] = React.useState('');

  const handleLanguageChange = async (event: React.ChangeEvent<HTMLSelectElement>) => {
    setIsSavingLanguage(true);
    setLanguageError('');
    try {
      await setLanguage(event.target.value as 'en' | 'am');
    } catch {
      setLanguageError(t('Unable to update language preference'));
    } finally {
      setIsSavingLanguage(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gov-ink">{t('Account Settings')}</h1>
        <p className="mt-1 text-sm text-gov-muted">
          {t('Manage your profile information, username, and password.')}
        </p>
      </div>
      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <label htmlFor="account-language" className="text-sm font-medium text-slate-700">
          {t('Language')}
        </label>
        <select
          id="account-language"
          value={language}
          onChange={handleLanguageChange}
          disabled={isSavingLanguage}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 sm:w-56"
        >
          <option value="en">{t('English')}</option>
          <option value="am">{t('Amharic')}</option>
        </select>
        {languageError && <p role="alert" className="text-sm text-rose-700 sm:basis-full">{languageError}</p>}
      </div>
      <ProfileModal isOpen onClose={() => undefined} embedded />
    </div>
  );
};

export default AccountSettingsPage;
