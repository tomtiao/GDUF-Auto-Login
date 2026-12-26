import { isCampusPortal } from './login-request.js';

const detectionURLs = [
    'http://developers.google.cn/generate_204',
    'http://g.cn/generate_204',
    'http://edge.microsoft.com/captiveportal/generate_204'
];

/**
 * Detect the GDUF captive portal using the probe response.
 * @returns {Promise<URL | undefined>}
 */
export async function detectPortal() {
    for (const url of detectionURLs) {
        try {
            const response = await fetch(url, {
                cache: 'no-store',
                signal: AbortSignal.timeout(5000)
            });
            if (response.status === 204) return;

            if (response.redirected) {
                const redirectURL = new URL(response.url);
                if (isCampusPortal(redirectURL)) return redirectURL;
            }

            if (response.headers.get('Server') !== 'MAGI 1.0') return;

            const html = await response.text();
            const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i)?.[1]
                ?? html.split(/<body\b/i, 1)[0];
            const firstHeadScript = head.match(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/i)?.[1];
            const portalAddress = firstHeadScript?.match(/location\.replace\(\s*"([^"]+)"\s*\)/)?.[1];
            if (portalAddress) {
                // The legacy MAGI page appends the original requested URL after the portal parameters.
                const portalURL = new URL(portalAddress.split('&url')[0]);
                if (isCampusPortal(portalURL)) return portalURL;
            }
        } catch {
            // Try the next probe if this one could not be read.
        }
    }
}
