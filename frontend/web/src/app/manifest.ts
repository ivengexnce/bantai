import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'BANTAI — Private Local-First AI Workbench',
    short_name: 'BANTAI',
    description: 'Apna Model. Apna Dimaag. Apna AI. Private local-first AI workbench for Web and Android.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0a0a0f',
    theme_color: '#f0b232',
    icons: [
      { src: '/icon.png', sizes: '192x192', type: 'image/png' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
      { src: '/brand-icon.png', sizes: '512x512', type: 'image/png' }
    ]
  };
}
