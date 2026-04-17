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

    // GET simple test
    if (req.method === 'GET' && !req.body?.path) {
        return res.status(200).json({
            status: "V5 ESM ENGINE ACTIVE! 🐿️",
            message: "If you see this, routing is working! Send a POST with data to talk to Naver.",
            time: new Date().toISOString()
        });
    }

    console.log(`[PROXY-V100] Request: ${req.method} ${req.url}`);

    // Disable any caching
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    try {
        const { method, path, apiKeyObj, body: reqBody } = req.body || {};
        console.log(`[PROXY-V100] Target: ${method} ${path}`);

        if (!path || !method) {
            return res.status(400).json({
                error: "필수 파라미터(method, path)가 누락되었습니다.",
                receivedBody: req.body
            });
        }

        if (!apiKeyObj?.secretKey || !apiKeyObj?.accessLicense || !apiKeyObj?.customerId) {
            return res.status(400).json({ error: "API 키가 누락되었습니다. 설정을 확인해주세요." });
        }

        const sKey = String(apiKeyObj.secretKey).trim();
        const aKey = String(apiKeyObj.accessLicense).trim();
        const cId = String(apiKeyObj.customerId).trim();
        const timestamp = Date.now().toString();
        const cleanPath = path.startsWith('/') ? path : `/${path}`;

        const signatureMessage = `${timestamp}.${method.toUpperCase()}.${cleanPath}`;
        const signature = crypto.createHmac('sha256', sKey).update(signatureMessage).digest('base64');

        const options = {
            hostname: 'api.naver.com',
            path: cleanPath,
            method: method.toUpperCase(),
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
                    res.status(proxyRes.statusCode || 200).json({
                        ...json,
                        _debug: { signatureMessage, path: cleanPath, method, timestamp }
                    });
                } catch (e) {
                    res.status(proxyRes.statusCode || 200).send(resData);
                }
            });
        });

        proxyReq.on('error', (e) => {
            res.status(500).json({
                error: "네이버 서버 통신 실패",
                detail: e.message,
                _debug: { signatureMessage, path: cleanPath }
            });
        });

        if (method.toUpperCase() !== 'GET' && reqBody) {
            proxyReq.write(JSON.stringify(reqBody));
        }
        proxyReq.end();

    } catch (err) {
        res.status(500).json({
            error: "중계 서버 내부 오류 (V5)",
            message: err.message,
            stack: err.stack
        });
    }
}
