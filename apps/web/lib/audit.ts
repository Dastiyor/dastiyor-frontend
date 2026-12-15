import { prisma } from '@/lib/prisma';

export type AuditAction =
    | 'LOGIN'
    | 'LOGIN_FAILED'
    | 'OTP_REJECTED'
    | 'PHONE_VERIFIED_BY_LOGIN'
    | 'LOGIN_OAUTH'
    | 'LOGIN_OAUTH_LINKED'
    | 'REGISTER'
    | 'REGISTER_OAUTH'
    | 'LOGOUT'
    | 'PASSWORD_RESET_REQUEST'
    | 'PASSWORD_RESET'
    | 'CREATE_TASK'
    | 'UPDATE_TASK'
    | 'CANCEL_TASK'
    | 'COMPLETE_TASK'
    | 'DELETE_TASK'
    | 'SUBMIT_RESPONSE'
    | 'ACCEPT_RESPONSE'
    | 'REJECT_RESPONSE'
    | 'SEND_MESSAGE'
    | 'DELETE_CONVERSATION'
    | 'LEAVE_REVIEW'
    | 'UPDATE_PROFILE'
    | 'CHANGE_PASSWORD'
    | 'DELETE_ACCOUNT'
    | 'SWITCH_ROLE'
    | 'TASK_LOOKS_LIKE_AD'
    | 'UPLOAD_FILE'
    | 'CREATE_SERVICE'
    | 'UPDATE_SERVICE'
    | 'DELETE_SERVICE';

interface AuditLogParams {
    action: AuditAction;
    userId?: string | null;
    entity?: string;
    entityId?: string;
    details?: Record<string, unknown>;
    ipAddress?: string;
}

/**
 * Log an action to the database audit trail.
 * Fire-and-forget — errors are caught and logged to console.
 */
export function logAction(params: AuditLogParams): void {
    const { action, userId, entity, entityId, details, ipAddress } = params;

    prisma.actionLog.create({
        data: {
            action,
            userId: userId || null,
            entity: entity || null,
            entityId: entityId || null,
            details: details ? JSON.stringify(details) : null,
            ipAddress: ipAddress || null,
        },
    }).catch((err) => {
        console.error('[AuditLog] Failed to write log:', err);
    });
}

/**
 * Extract client IP from request (works with Vercel/proxied setups).
 */
const IP_REGEX = /^[\d.:a-fA-F]+$/;

export function getRequestIP(request: Request): string {
    const fwd = request.headers.get('x-forwarded-for');
    if (fwd) {
        const candidate = fwd.split(',')[0].trim();
        if (IP_REGEX.test(candidate)) return candidate;
    }
    const realIP = request.headers.get('x-real-ip');
    if (realIP && IP_REGEX.test(realIP.trim())) return realIP.trim();
    return 'unknown';
}
