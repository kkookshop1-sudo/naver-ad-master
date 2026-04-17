import https from 'https';
import crypto from 'crypto';

export default async function handler(req, res) {
    // CORS headers
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Timestamp, X-API-KEY, X-Customer, X-Signature');

    // OPTIONS handler
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    // GET health check
    if (req.method === 'GET' && (!req.body || !req.body.path)) {
        return res.status(200).json({
            status: "V301 NAVER-ENGINE ACTIVE! 🐿️",
            message: "Signature rules & Hostname updated per official docs.",
            hostname: "api.searchad.naver.com",
            time: new Date().toISOString()
        });
    }

    console.log(`[PROXY-V301] Request: ${req.method} ${req.url}`);

    // CORS & Cache
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    try {
        // Support both req.body (POST) and req.query (GET if used directly)
        const payload = (req.method === 'POST' || req.method === 'PUT') ? req.body : req.query;
        const { method: targetMethod, path: targetPath, apiKeyObj, body: targetBody } = payload || {};

        if (!targetPath || !targetMethod) {
            return res.status(400).json({
                error: "필수 파라미터(method, path)가 누락되었습니다.",
                receivedBody: req.body,
                receivedQuery: req.query
            });
        }

        if (!apiKeyObj?.secretKey || !apiKeyObj?.accessLicense || !apiKeyObj?.customerId) {
            return res.status(400).json({ error: "API 키가 누락되었습니다. 설정을 확인해주세요." });
        }

        const sKey = String(apiKeyObj.secretKey).trim();
        const aKey = String(apiKeyObj.accessLicense).trim();
        const cId = String(apiKeyObj.customerId).trim();
        const timestamp = Date.now().toString();

        // 1. Separate Pure Path (for Signature) and Full Path (for Request)
        // path example: "/ncc/campaigns" or "/keywordstool?hintKeywords=test"
        const [purePath, queryString] = targetPath.split('?');
        const cleanPurePath = purePath.startsWith('/') ? purePath : `/${purePath}`;
        const fullPath = queryString ? `${cleanPurePath}?${queryString}` : cleanPurePath;

        // 2. Generate Signature using ONLY Pure Path (excluding query string)
        const signatureMessage = `${timestamp}.${targetMethod.toUpperCase()}.${cleanPurePath}`;
        const hmac = crypto.createHmac('sha256', sKey);
        const signature = hmac.update(signatureMessage).digest('base64');

        console.log(`[PROXY-V301] Target: ${targetMethod.toUpperCase()} ${fullPath}`);
        const options = {
            hostname: 'api.searchad.naver.com',
            path: fullPath,
            method: targetMethod.toUpperCase(),
            headers: {
                'X-Timestamp': timestamp,
                'X-API-KEY': aKey,
                'X-Customer': cId,
                'X-Signature': signature,
                'Content-Type': 'application/json'
            }
        };

        const proxyReq = https.request(options, (proxyRes) => {
            let resData = '';
            proxyRes.on('data', (chunk) => { resData += chunk; });
            proxyRes.on('end', () => {
                try {
                    const json = JSON.parse(resData);
                    let finalResponse = {
                        ...(Array.isArray(json) ? { list: json } : json),
                        _debug: {
                            version: "V301-FIXED",
                            signatureMessage,
                            fullPath,
                            targetMethod: targetMethod.toUpperCase(),
                            timestamp,
                            purePath: cleanPurePath
                        }
                    };
                    res.status(proxyRes.statusCode || 200).json(finalResponse);
                } catch (e) {
                    res.status(proxyRes.statusCode || 200).send(resData);
                }
            });
        });

        proxyReq.on('error', (e) => {
            console.error(`[PROXY-V301] Error: ${e.message}`);
            res.status(500).json({
                error: "네이버 서버 통신 실패",
                detail: e.message,
                _debug: { signatureMessage, fullPath }
            });
        });

        if (targetMethod.toUpperCase() !== 'GET' && targetBody) {
            proxyReq.write(JSON.stringify(targetBody));
        }
        proxyReq.end();

    } catch (err) {
        console.error(`[PROXY-V301] Exception: ${err.message}`);
        res.status(500).json({
            error: "중계 서버 내부 오류 (V301)",
            message: err.message,
            stack: err.stack
        });
    }
}
