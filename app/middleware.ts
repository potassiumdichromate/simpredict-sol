// app/middleware.ts
// Geo-blocking middleware for restricted jurisdictions

import { NextRequest, NextResponse } from 'next/server';

// Countries to block (ISO 3166-1 alpha-2)
// Adjust based on legal requirements
const BLOCKED_COUNTRIES = (process.env.BLOCKED_COUNTRIES ?? 'US,GB')
  .split(',')
  .map((c) => c.trim().toUpperCase());

// Paths that bypass geo-blocking
const BYPASS_PATHS = ['/api/', '/legal', '/terms', '/privacy', '/_next/', '/favicon.ico'];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow bypass paths
  if (BYPASS_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Get country from Cloudflare/Vercel headers
  const country =
    request.headers.get('cf-ipcountry') ||
    request.headers.get('x-vercel-ip-country') ||
    '';

  const countryCode = country.toUpperCase().trim();

  if (countryCode && BLOCKED_COUNTRIES.includes(countryCode)) {
    // Redirect to geo-blocked page
    const blockedUrl = new URL('/geo-blocked', request.url);
    return NextResponse.rewrite(blockedUrl);
  }

  // Add security headers to all responses
  const response = NextResponse.next();

  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-XSS-Protection', '1; mode=block');

  return response;
}

export const config = {
  // Match all paths except static files
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
