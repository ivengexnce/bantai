const rawSiteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bantai.ai').trim().replace(/\/+$/, '');

export const SITE_URL = /^https?:\/\//i.test(rawSiteUrl) ? rawSiteUrl : 'https://bantai.ai';//i.test(rawSiteUrl) ? rawSiteUrl : 'https://bantai.ai';

export const SITE_CONTACT = {
  owner: 'Meet Maru',
  brand: 'BANTAI',
  email: 'workwithmeetmaru@gmail.com',
  address: 'Mumbai, Maharashtra, India',
  website: 'https://meetmaru.netlify.app',
  github: 'https://github.com/ivengexnce/bantai'
} as const;

export const GA_MEASUREMENT_ID = (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || '').trim();
