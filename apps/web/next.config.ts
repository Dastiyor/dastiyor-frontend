import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

// Security headers and CSP are now set in middleware.ts (nonce-based CSP).
// next.config.ts only keeps non-security response headers here.

const nextConfig: NextConfig = {
    // PostHog's API paths end in a slash; don't redirect them away from it.
    skipTrailingSlashRedirect: true,
    experimental: {
        serverActions: {
            bodySizeLimit: '2mb',
        },
    },
    // PostHog through our own domain (see components/Analytics.tsx).
    async rewrites() {
        return [
            { source: '/ingest/static/:path*', destination: 'https://us-assets.i.posthog.com/static/:path*' },
            { source: '/ingest/:path*', destination: 'https://us.i.posthog.com/:path*' },
        ];
    },
    async redirects() {
        return [
            { source: '/categories', destination: '/tasks', permanent: false },
            { source: '/services', destination: '/professionals', permanent: false },
        ];
    },
};

export default withSentryConfig(nextConfig, {
    org: "dastiyor-3a",
    project: "javascript-nextjs",
    telemetry: false,
    silent: !process.env.CI,
    // Source maps are uploaded only when the build has a token for that org.
    sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
});
