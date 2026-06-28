const getApiKeys = (userId?: string) => {
    if (!userId || userId === '') return null; // No userId, no keys. No fallback to shared keys.
    const keyName = `naver_ad_api_keys_${userId}`;
    const stored = localStorage.getItem(keyName);
    return stored ? JSON.parse(stored) : null;
};

// 중계 서버 주소 (Vercel Serverless Function)
const PROXY_SERVER_URL = '/api/v301';

export const naverAdApi = {
    // 캠페인 목록 가져오기
    getCampaigns: async (userId?: string) => {
        const keys = getApiKeys(userId);
        if (!keys) throw new Error('API 키가 설정되지 않았습니다.');

        const response = await fetch(`${PROXY_SERVER_URL}?v=${Date.now()}&fresh=true`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                method: 'GET',
                path: '/ncc/campaigns',
                apiKeyObj: keys
            })
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            const msg = errorData.detail || errorData.message || (errorData.errors ? errorData.errors[0].message : `서버 오류 (${response.status})`);
            throw new Error(msg);
        }

        return response.json();
    },

    // 키워드 도구: 연관 키워드 및 검색량 조회
    getKeywordStats: async (keyword: string, userId?: string) => {
        const keys = getApiKeys(userId);
        if (!keys) throw new Error('API 키가 설정되지 않았습니다.');

        // [핵심] 키워드 인코딩을 여기서 마친 '최종 주소'를 보냅니다.
        const encodedKeyword = encodeURIComponent(keyword);
        const queryPath = `/keywordstool?hintKeywords=${encodedKeyword}&showDetail=1`;

        const response = await fetch(`${PROXY_SERVER_URL}?v=${Date.now()}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                method: 'GET',
                path: queryPath,
                apiKeyObj: keys
            })
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || `네이버 응답 오류 (${response.status})`);
        }

        return response.json();
    },

    // 성능 통계 데이터 조회
    getStats: async (id: string, startDate: string, endDate: string, statTy: string = 'CAMPAIGN', userId?: string) => {
        const keys = getApiKeys(userId);
        if (!keys) throw new Error('API 키가 설정되지 않았습니다.');

        const timeRangeStr = JSON.stringify({ since: startDate, until: endDate });
        const encodedTimeRange = encodeURIComponent(timeRangeStr);

        // id가 여러 개면 ids=... , 하나면 id=... 으로 처리 (timeIncrement=1은 id(단수)에서만 작동함)
        const isMultiple = id.includes(',');
        const idParam = isMultiple ? `ids=${encodeURIComponent(id)}` : `id=${encodeURIComponent(id)}`;

        const fields = JSON.stringify(["impCnt", "clkCnt", "ctr", "salesAmt", "convAmt"]);

        // [V301 핵심 수칙] 순수 경로와 쿼리 스트링을 명확히 구분하여 전달
        const queryPath = `/stats?fields=${encodeURIComponent(fields)}&${idParam}&statTy=${statTy}&timeRange=${encodedTimeRange}${!isMultiple ? '&timeIncrement=1' : ''}`;

        try {
            const response = await fetch(`${PROXY_SERVER_URL}?v=${Date.now()}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    method: 'GET',
                    path: queryPath,
                    apiKeyObj: keys
                })
            });

            if (!response.ok) return null;
            return response.json();
        } catch (err) {
            console.error('Stats fetch error:', err);
            return null;
        }
    },

    // 실제 캠페인 생성
    createCampaign: async (campaignData: any, userId?: string) => {
        const keys = getApiKeys(userId);
        if (!keys) throw new Error('API 키가 설정되지 않았습니다.');

        const payload = {
            name: campaignData.name,
            campaignTp: campaignData.type === 'powerlink' ? 'WEB_SITE' : 'SHOPPING',
            deliveryMethod: 'STANDARD',
            useDailyBudget: campaignData.dailyBudget > 0,
            dailyBudget: campaignData.dailyBudget || 0,
            status: 'PAUSED',
        };

        const response = await fetch(`${PROXY_SERVER_URL}?v=${Date.now()}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                method: 'POST',
                path: '/ncc/campaigns',
                apiKeyObj: keys,
                body: payload
            })
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            const msg = error.detail || error.message || (error.errors ? error.errors[0].message : null) || error.title || '캠페인 생성 실패';
            throw new Error(msg);
        }
        return response.json();
    },

    // 광고 그룹 조회
    getAdGroups: async (campaignId: string, userId?: string) => {
        const keys = getApiKeys(userId);
        if (!keys) throw new Error('API 키가 설정되지 않았습니다.');
        const response = await fetch(`${PROXY_SERVER_URL}?v=${Date.now()}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                method: 'GET',
                path: `/ncc/adgroups?nccCampaignId=${campaignId}`,
                apiKeyObj: keys
            })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.detail || error.message || `광고그룹 조회 실패 (${response.status})`);
        }
        return response.json();
    },

    // 키워드 조회
    getKeywords: async (adGroupId: string, userId?: string) => {
        const keys = getApiKeys(userId);
        if (!keys) throw new Error('API 키가 설정되지 않았습니다.');
        const response = await fetch(`${PROXY_SERVER_URL}?v=${Date.now()}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                method: 'GET',
                path: `/ncc/keywords?nccAdgroupId=${adGroupId}`,
                apiKeyObj: keys
            })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.detail || error.message || `키워드 조회 실패 (${response.status})`);
        }
        return response.json();
    },

    // 광고 그룹 생성
    createAdGroup: async (campaignId: string, adGroupName: string, userId?: string) => {
        const keys = getApiKeys(userId);
        if (!keys) throw new Error('API 키가 설정되지 않았습니다.');
        const payload = {
            nccCampaignId: campaignId,
            name: adGroupName,
            mobilePlatformTerm: 'ALL',
            pcPlatformTerm: 'ALL',
            status: 'PAUSED', // 생성 시에는 안전하게 중지 상태로
            itemTp: 'SEARCH'
        };
        const response = await fetch(`${PROXY_SERVER_URL}?v=${Date.now()}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                method: 'POST',
                path: '/ncc/adgroups',
                apiKeyObj: keys,
                body: payload
            })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            const msg = error.detail || error.message || (error.errors ? error.errors[0].message : null) || error.title || '광고그룹 생성 실패';
            throw new Error(msg);
        }
        return response.json();
    },

    // 키워드 대량/단일 생성
    createKeywords: async (adGroupId: string, keywords: { keyword: string, bid?: number }[], userId?: string) => {
        const keys = getApiKeys(userId);
        if (!keys) throw new Error('API 키가 설정되지 않았습니다.');
        
        const kw = keywords[0];
        const payload = {
            nccAdgroupId: adGroupId,
            keyword: kw.keyword.trim(),
            bid: kw.bid || 70,
            status: 'PAUSED'
        };

        const response = await fetch(`${PROXY_SERVER_URL}?v=${Date.now()}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                method: 'POST',
                path: `/ncc/keywords?nccAdgroupId=${adGroupId}`, // [수정] 쿼리 스트링으로 전달 시도
                apiKeyObj: keys,
                body: payload
            })
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            const msg = error.detail || error.message || (error.errors ? error.errors[0].message : null) || error.title || '키워드 등록 실패';
            throw new Error(msg);
        }
        return response.json();
    },

    // 캠페인 상태 변경
    updateCampaignStatus: async (campaignId: string, userLock: boolean, userId?: string) => {
        const keys = getApiKeys(userId);
        if (!keys) throw new Error('API 키가 설정되지 않았습니다.');
        const response = await fetch(`${PROXY_SERVER_URL}?v=${Date.now()}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                method: 'PUT',
                path: `/ncc/campaigns/${campaignId}?fields=userLock`,
                apiKeyObj: keys,
                body: { userLock: userLock }
            })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.detail || error.message || `상태 변경 실패 (${response.status})`);
        }
        return response.json();
    },

    // 입찰가 조회 (예상 입찰가)
    getEstimateBid: async (keyword: string, userId?: string) => {
        const keys = getApiKeys(userId);
        if (!keys) return null;

        try {
            const response = await fetch(`${PROXY_SERVER_URL}?v=${Date.now()}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    method: 'POST',
                    path: '/estimate/average-position-bid/keyword',
                    apiKeyObj: keys,
                    body: {
                        device: 'PC',
                        items: [{ key: keyword.trim(), position: 1 }]
                    }
                })
            });

            if (!response.ok) {
                const err = await response.json().catch(() => ({}));
                throw new Error(err.message || `Status ${response.status}`);
            }
            return await response.json();
        } catch (e: any) {
            console.error('Bid Estimate Error:', e);
            throw e;
        }
    },
    // 상위 캠페인들의 일별 통계 합계 가져오기 (리포트용)
    getAggregatedDailyStats: async (ids: string[], startDate: string, endDate: string, userId?: string) => {
        // 일별 통계는 복수 ID 조회가 불가능하므로 상위 20개 캠페인에 대해 개별 호출 후 병합
        const statsPromises = ids.slice(0, 20).map(id => naverAdApi.getStats(id, startDate, endDate, 'CAMPAIGN', userId));
        const results = await Promise.all(statsPromises);

        const dailyMap: any = {};
        results.filter(r => r !== null).forEach(res => {
            const list = res?.dailyStatResponse?.data || res?.data || [];
            if (Array.isArray(list)) {
                list.forEach((s: any) => {
                    const d = s.dateStart || s.date;
                    if (!d) return;
                    if (!dailyMap[d]) dailyMap[d] = { date: d, imp: 0, clk: 0, cost: 0, sales: 0, conv: 0, directRev: 0, indirectRev: 0 };
                    dailyMap[d].imp += s.impCnt || 0;
                    dailyMap[d].clk += s.clkCnt || 0;
                    dailyMap[d].cost += s.salesAmt || 0;
                    dailyMap[d].sales += s.convAmt || 0;
                    dailyMap[d].conv += s.ccnt || 0;
                    dailyMap[d].directRev += s.directConvAmt || 0;
                    dailyMap[d].indirectRev += (s.convAmt || 0) - (s.directConvAmt || 0); // 간접은 전체에서 직접을 뺀 값으로 계산
                });
            }
        });
        return Object.values(dailyMap).sort((a: any, b: any) => a.date.localeCompare(b.date));
    },

    // 키워드 상태 변경 (userLock: true -> OFF / false -> ON)
    updateKeywordStatus: async (keywordId: string, userLock: boolean, userId?: string) => {
        const keys = getApiKeys(userId);
        if (!keys) throw new Error('API 키가 설정되지 않았습니다.');
        const response = await fetch(`${PROXY_SERVER_URL}?v=${Date.now()}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                method: 'PUT',
                path: `/ncc/keywords/${keywordId}?fields=userLock`,
                apiKeyObj: keys,
                body: { userLock: userLock }
            })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.detail || error.message || `키워드 상태 변경 실패 (${response.status})`);
        }
        return response.json();
    },

    // 키워드 입찰가 변경
    updateKeywordBid: async (keywordId: string, bid: number, userId?: string) => {
        const keys = getApiKeys(userId);
        if (!keys) throw new Error('API 키가 설정되지 않았습니다.');
        const response = await fetch(`${PROXY_SERVER_URL}?v=${Date.now()}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                method: 'PUT',
                path: `/ncc/keywords/${keywordId}?fields=bid`,
                apiKeyObj: keys,
                body: { bid: bid }
            })
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.detail || error.message || `키워드 입찰가 변경 실패 (${response.status})`);
        }
        return response.json();
    }
};
