/** Event names shared by the website and the server; keep in step with apps/mobile/lib/analytics.ts. */
export const AnalyticsEvent = {
    SignUpCompleted: 'sign_up_completed',
    LoginCompleted: 'login_completed',
    TaskCreateStarted: 'task_create_started',
    TaskCreateCompleted: 'task_create_completed',
    TaskCreateValidationFailed: 'task_create_validation_failed',
    ResponseSubmitted: 'response_submitted',
    AdOfferShown: 'ad_offer_shown',
    AdOfferAccepted: 'ad_offer_accepted',
    AdOfferDeclined: 'ad_offer_declined',
    ServiceCreatedFromTask: 'service_created_from_task',
    // Sent by the server (lib/subscription-events.ts).
    SubscriptionRenewed: 'subscription_renewed',
    SubscriptionCancelled: 'subscription_cancelled',
} as const;
