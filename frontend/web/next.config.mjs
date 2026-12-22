/** @type {import('next').NextConfig} */
const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
let apiOrigin = 'http://localhost:4000';
try {
  apiOrigin = new URL(apiUrl).origin;
} catch {
  apiOrigin = 'http://localhost:4000';
}

const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  compress: true,
  reactStrictMode: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  transpilePackages: ['@bantai/shared', 'lucide-react'],
  env: {
    NEXT_PUBLIC_API_URL: apiUrl
  },
  async headers() {
    const isProd = process.env.NODE_ENV === 'production';
    const hasGa = Boolean((process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || '').trim());
    const gaScripts = hasGa ? ' https://www.googletagmanager.com' : '';
    const gaConnect = hasGa ? ' https://www.google-analytics.com https://region1.google-analytics.com' : '';
    const isHttpsOrigin = /^https:\/\//i.test(apiUrl);
    const cspDirectives = [
      "default-src 'self'",
      isProd
        ? `script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client${gaScripts}`
        : `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://accounts.google.com/gsi/client${gaScripts}`,
      "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
      "font-src 'self' data:",
      "img-src 'self' data: blob: https://lh3.googleusercontent.com",
      "media-src 'self' blob:",
      `connect-src 'self' ${apiOrigin} https://accounts.google.com/gsi/${gaConnect}`,
      "frame-src https://accounts.google.com/gsi/",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'"
    ];
    if (isProd && isHttpsOrigin) {
      cspDirectives.push('upgrade-insecure-requests');
    }
    const csp = cspDirectives.join('; ');

    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          ...(isProd
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
            : []),
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self)' }
        ]
      }
    ];
  }
};

export default nextConfig;
