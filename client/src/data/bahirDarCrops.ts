export interface CropItem {
  am: string;
  en: string;
}

export interface CropCategory {
  id: string;
  am: string;
  en: string;
  crops: CropItem[];
}

export const BAHIR_DAR_CROP_CATEGORIES: CropCategory[] = [
  {
    id: 'fruits',
    am: 'ፍራፍሬ',
    en: 'Fruits',
    crops: [
      { am: 'ማንጎ', en: 'Mango' },
      { am: 'ፓፓያ', en: 'Papaya' },
      { am: 'አቮካዶ', en: 'Avocado' },
      { am: 'ሙዝ', en: 'Banana' },
      { am: 'ዘይቱን / ጉዋቫ', en: 'Guava' },
      { am: 'ሐብሐብ', en: 'Watermelon' },
      { am: 'ሎሚ', en: 'Lemon' },
      { am: 'ብርቱካን', en: 'Orange' },
      { am: 'መንደሪን', en: 'Mandarin' },
      { am: 'ፓሽን ፍሩት', en: 'Passion Fruit' },
    ],
  },
  {
    id: 'cereals',
    am: 'የብዕር ሰብሎች',
    en: 'Cereals / Small Grains',
    crops: [
      { am: 'ጤፍ', en: 'Teff' },
      { am: 'ስንዴ', en: 'Wheat' },
      { am: 'ሩዝ', en: 'Rice' },
      { am: 'ዳጉሳ', en: 'Finger Millet' },
      { am: 'ገብስ', en: 'Barley' },
    ],
  },
  {
    id: 'roots',
    am: 'ሥራ-ሥር ሰብሎች',
    en: 'Root & Tuber Crops',
    crops: [
      { am: 'ድንች', en: 'Potato' },
      { am: 'ቀይ ሽንኩርት', en: 'Red Onion' },
      { am: 'ነጭ ሽንኩርት', en: 'Garlic' },
      { am: 'ካሮት', en: 'Carrot' },
      { am: 'ቀይ ሥር', en: 'Beetroot' },
      { am: 'ስኳር ድንች', en: 'Sweet Potato' },
      { am: 'ካሳቫ', en: 'Cassava' },
    ],
  },
  {
    id: 'stalk',
    am: 'የአገዳ ሰብሎች',
    en: 'Stalk Crops',
    crops: [
      { am: 'በቆሎ', en: 'Maize' },
      { am: 'ማሽላ', en: 'Sorghum' },
      { am: 'ሸንኮራ አገዳ', en: 'Sugarcane' },
    ],
  },
  {
    id: 'vegetables',
    am: 'የጓሮ አትክልቶች',
    en: 'Vegetables',
    crops: [
      { am: 'ቆስጣ', en: 'Swiss Chard' },
      { am: 'የአበሻ ጎመን', en: 'Kale' },
      { am: 'ጥቅል ጎመን', en: 'Cabbage' },
      { am: 'ሰላጣ', en: 'Lettuce' },
      { am: 'አማራንዝ', en: 'Amaranth' },
      { am: 'ቲማቲም', en: 'Tomato' },
      { am: 'ቃሪያ', en: 'Hot Pepper' },
      { am: 'ፈረንጅ ቃሪያ', en: 'Sweet Pepper' },
      { am: 'ዱባ', en: 'Pumpkin' },
      { am: 'ዝኩኒ', en: 'Zucchini' },
      { am: 'ኦክራ', en: 'Okra' },
    ],
  },
  {
    id: 'legumes',
    am: 'ጥራጥሬ ሰብሎች',
    en: 'Legumes',
    crops: [
      { am: 'ቦሎቄ', en: 'Cowpea' },
      { am: 'ባቄላ', en: 'Faba Bean' },
      { am: 'አተር', en: 'Field Pea' },
      { am: 'አኩሪ አተር', en: 'Soybean' },
      { am: 'ባቄላ ቀይ', en: 'Common Bean' },
    ],
  },
  {
    id: 'oil_crops',
    am: 'የቅባት ሰብሎች',
    en: 'Oil Crops',
    crops: [
      { am: 'ኑግ', en: 'Niger Seed' },
      { am: 'ሰሊጥ', en: 'Sesame' },
      { am: 'ለውዝ', en: 'Groundnut' },
    ],
  },
];

export const formatCropValue = (crop: CropItem): string => `${crop.am} (${crop.en})`;
