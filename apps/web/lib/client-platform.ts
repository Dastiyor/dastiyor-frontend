export type ClientPlatform = 'ios' | 'android' | 'web';

/**
 * Who is asking. Current app builds say so in `X-App-Platform`; ones from before
 * that are told apart by React Native's own User-Agent (OkHttp on Android,
 * CFNetwork on iOS, which browsers do not send).
 */
export function clientPlatform(request: Request): ClientPlatform {
    const declared = request.headers.get('x-app-platform');
    if (declared === 'ios' || declared === 'android') return declared;
    const agent = request.headers.get('user-agent') ?? '';
    if (/^okhttp\//i.test(agent)) return 'android';
    if (/CFNetwork\//.test(agent)) return 'ios';
    return 'web';
}
