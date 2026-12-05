import { commonTranslations } from './common';
import { generalTranslations } from './general';
import { navigationTranslations } from './navigation';
import { agricultureTranslations } from './agriculture';
import { operationsTranslations } from './operations';
import { tradeTranslations } from './trade';

export const amharicTranslations: Record<string, string> = {
  ...commonTranslations,
  ...agricultureTranslations,
  ...tradeTranslations,
  ...operationsTranslations,
  ...generalTranslations,
  ...navigationTranslations,
};

export {
  commonTranslations,
  agricultureTranslations,
  operationsTranslations,
  tradeTranslations,
  generalTranslations,
  navigationTranslations,
};
