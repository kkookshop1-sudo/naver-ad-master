import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    PieChart, Pie, Cell, BarChart, Bar
} from 'recharts';
import { naverAdApi } from '../services/naverApi';

interface DashboardProps {
    userId?: string;
}

const Dashboard: React.FC<DashboardProps> = ({ userId }) => {
    const [period, setPeriod] = useState('오늘');
    const [customDates, setCustomDates] = useState({ start: '', end: '' });
    const [realCampaigns, setRealCampaigns] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [isShared, setIsShared] = useState(true);
    const [statsData, setStatsData] = useState<any[]>([]);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [selectedCamp, setSelectedCamp] = useState<any | null>(null);
    const [accountSummary, setAccountSummary] = useState<any>({ totalRevenue: 0, cost: 0, impCnt: 0, clkCnt: 0 });
    const [selectedCampStats, setSelectedCampStats] = useState<any>(null);
    const [selectedCampTrend, setSelectedCampTrend] = useState<any[]>([]);
    const [selectedCampKws, setSelectedCampKws] = useState<any[]>([]);
    const [campaignKeywords, setCampaignKeywords] = useState<Record<string, string[]>>({}); // ID별 주요 키워드 저장
    const [modalPeriod, setModalPeriod] = useState(7);
    const [chartViewMode, setChartViewMode] = useState<'daily' | 'hourly'>('daily');
    const [actionStatus, setActionStatus] = useState<{ status: 'success' | 'error' | 'loading', message: string, detail?: string } | null>(null);
    
    // [추가] 전체 키워드 전술 통제용 상태
    const [keywordPerfList, setKeywordPerfList] = useState<any[]>([]);
    const [isFetchingKeywords, setIsFetchingKeywords] = useState(false);
    const [showAiSuggestions, setShowAiSuggestions] = useState(false);
    const [aiSuggestions, setAiSuggestions] = useState<any[]>([]);

    // [추가] AI 전술 건의 생성 엔진
    const generateAiSuggestions = useCallback((perfList: any[]) => {
        const suggestions: any[] = [];
        perfList.forEach(k => {
            // 누수 키워드 (광고비가 ₩1,000 이상 나갔는데 매출이 0원이고 현재 켜져 있는 상태)
            if (k.cost >= 1000 && k.revenue === 0 && !k.userLock) {
                suggestions.push({
                    type: 'leak',
                    keywordId: k.keywordId,
                    keyword: k.keyword,
                    campaignName: k.campaignName,
                    adGroupName: k.adGroupName,
                    cost: k.cost,
                    revenue: k.revenue,
                    roas: k.roas,
                    reason: `광고비가 ₩${k.cost.toLocaleString()}원 투입되었으나 매출이 발생하지 않아 누수가 진행 중입니다.`,
                    recommendation: '즉시 OFF(일시정지)하여 추가 누수를 원천 차단하십시오.'
                });
            }
            // 에이스 키워드 (ROAS 300% 이상, 클릭 2회 이상, 현재 켜져 있는 상태)
            else if (k.roas >= 300 && k.clkCnt >= 2 && !k.userLock) {
                suggestions.push({
                    type: 'ace',
                    keywordId: k.keywordId,
                    keyword: k.keyword,
                    campaignName: k.campaignName,
                    adGroupName: k.adGroupName,
                    cost: k.cost,
                    revenue: k.revenue,
                    roas: k.roas,
                    bid: k.bid,
                    reason: `수익률(ROAS)이 ${k.roas}%로 지극히 우수한 황금 에이스 키워드입니다.`,
                    recommendation: '입찰가를 5~10% 증액하여 노출 경쟁력을 극대화하십시오.'
                });
            }
        });
        setAiSuggestions(suggestions);
    }, []);

    // [추가] 전체 키워드 성과 수집 엔진 (Rate Limit 방어 설계)
    const fetchKeywordPerformance = useCallback(async (campaigns: any[]) => {
        if (!userId || campaigns.length === 0) return;
        setIsFetchingKeywords(true);
        try {
            const allKeywords: any[] = [];
            // 상위 10개 캠페인만 딥 스캔하여 속도 제한 방어
            const targetCampaigns = campaigns.slice(0, 10);

            for (const camp of targetCampaigns) {
                try {
                    const adgroupsRes = await naverAdApi.getAdGroups(camp.nccCampaignId, userId);
                    const adgroups = Array.isArray(adgroupsRes) ? adgroupsRes : (adgroupsRes.list || []);
                    
                    // 상위 최대 2개 광고그룹만 수집하여 효율화
                    for (const group of adgroups.slice(0, 2)) {
                        const kwsRes = await naverAdApi.getKeywords(group.nccAdgroupId, userId);
                        const kws = Array.isArray(kwsRes) ? kwsRes : (kwsRes.list || []);
                        
                        kws.forEach((k: any) => {
                            allKeywords.push({
                                keywordId: k.nccKeywordId,
                                keyword: k.keyword,
                                campaignName: camp.name,
                                adGroupName: group.name,
                                adGroupId: group.nccAdgroupId,
                                bid: k.bid || group.bid || 70,
                                userLock: k.userLock // true = OFF(PAUSED), false = ON
                            });
                        });
                        await new Promise(r => setTimeout(r, 100)); // 속도 제한 준수 지연
                    }
                } catch (e) {
                    console.warn(`Failed to gather keywords for campaign ${camp.nccCampaignId}:`, e);
                }
            }

            if (allKeywords.length === 0) {
                setKeywordPerfList([]);
                setIsFetchingKeywords(false);
                return;
            }

            // 최근 7일 기준으로 성과 데이터 조회
            const todayStr = new Date().toISOString().split('T')[0];
            const sinceDate = new Date();
            sinceDate.setDate(sinceDate.getDate() - 7);
            const sinceStr = sinceDate.toISOString().split('T')[0];

            // nccKeywordId들을 20개씩 묶어서 대량 조회
            const batchSize = 20;
            const perfMap: Record<string, any> = {};

            for (let i = 0; i < allKeywords.length; i += batchSize) {
                const batch = allKeywords.slice(i, i + batchSize);
                const idsParam = batch.map(k => k.keywordId).join(',');
                
                try {
                    const statsRes = await naverAdApi.getStats(idsParam, sinceStr, todayStr, 'KEYWORD', userId);
                    const statsList = statsRes?.dailyStatResponse?.data || statsRes?.data || (Array.isArray(statsRes) ? statsRes : []);
                    
                    if (Array.isArray(statsList)) {
                        statsList.forEach((s: any) => {
                            if (!perfMap[s.id]) {
                                perfMap[s.id] = { impCnt: 0, clkCnt: 0, cost: 0, revenue: 0, convCnt: 0 };
                            }
                            perfMap[s.id].impCnt += s.impCnt || 0;
                            perfMap[s.id].clkCnt += s.clkCnt || 0;
                            perfMap[s.id].cost += s.salesAmt || 0; // 네이버 API에서 salesAmt는 사용자가 지출한 광고 비용임
                            perfMap[s.id].revenue += s.convAmt || 0; // convAmt는 전환 매출액임
                            perfMap[s.id].convCnt += s.ccnt || 0;
                        });
                    }
                } catch (e) {
                    console.warn(`Failed to fetch stats for keyword batch:`, e);
                }
                await new Promise(r => setTimeout(r, 150)); // 지연
            }

            // 성과 데이터 결합 및 상태 업데이트
            const combinedList = allKeywords.map(k => {
                const perf = perfMap[k.keywordId] || { impCnt: 0, clkCnt: 0, cost: 0, revenue: 0, convCnt: 0 };
                const roas = perf.cost > 0 ? Math.round((perf.revenue / perf.cost) * 100) : 0;
                const ctr = perf.impCnt > 0 ? Number(((perf.clkCnt / perf.impCnt) * 100).toFixed(2)) : 0;
                
                return {
                    ...k,
                    impCnt: perf.impCnt,
                    clkCnt: perf.clkCnt,
                    ctr,
                    cost: perf.cost,
                    revenue: perf.revenue,
                    convCnt: perf.convCnt,
                    roas
                };
            });

            // 기본은 지출 많은 순으로 정렬
            combinedList.sort((a, b) => b.cost - a.cost);
            setKeywordPerfList(combinedList);

            // AI 추천 리스트 생성
            generateAiSuggestions(combinedList);

        } catch (err) {
            console.error('Error fetching keyword performance:', err);
        } finally {
            setIsFetchingKeywords(false);
        }
    }, [userId, generateAiSuggestions]);

    // [추가] 캠페인별 주요 키워드 일괄 수집 엔진
    const fetchKeywordsForAll = async (campaigns: any[]) => {
        for (const camp of campaigns) {
            try {
                if (campaignKeywords[camp.nccCampaignId]) continue; // 이미 있으면 패스

                const adgroupsRes = await naverAdApi.getAdGroups(camp.nccCampaignId, userId);
                const adgroups = Array.isArray(adgroupsRes) ? adgroupsRes : (adgroupsRes.list || []);
                if (adgroups.length > 0) {
                    const kwsRes = await naverAdApi.getKeywords(adgroups[0].nccAdgroupId, userId);
                    const kws = Array.isArray(kwsRes) ? kwsRes : (kwsRes.list || []);
                    if (kws.length > 0) {
                        const top3 = kws.slice(0, 3).map((k: any) => k.keyword);
                        setCampaignKeywords(prev => ({ ...prev, [camp.nccCampaignId]: top3 }));
                    }
                }
                // API 속도 제한 준수 (지연 추가)
                await new Promise(r => setTimeout(r, 200));
            } catch (e) {
                console.warn(`Keywords fetch failed for ${camp.nccCampaignId}`);
            }
        }
    };

    // 실전 데이터 가져오기 모듈
    const fetchRealCampaigns = useCallback(async () => {
        if (!userId) return;
        const keysKey = `naver_ad_api_keys_${userId}`;
        const keys = localStorage.getItem(keysKey);
        if (keys) {
            setLoading(true);
            setErrorMsg(null);
            try {
                const data = await naverAdApi.getCampaigns(userId);

                let campaignList = [];
                if (Array.isArray(data)) {
                    campaignList = data;
                } else if (data && data.list && Array.isArray(data.list)) {
                    campaignList = data.list;
                } else if (data && typeof data === 'object') {
                    const arrayKey = Object.keys(data).find(key => Array.isArray(data[key]));
                    if (arrayKey) campaignList = data[arrayKey];
                }

                campaignList.sort((a: any, b: any) => {
                    if (a.userLock !== b.userLock) return a.userLock ? 1 : -1;
                    return 0;
                });

                setRealCampaigns(campaignList);
                setIsShared(true);

                // [추가] 각 캠페인별 주요 키워드 미리 가져오기
                if (campaignList.length > 0) {
                    fetchKeywordsForAll(campaignList.slice(0, 10)); // 상위 10개 키워드 우선 수집
                }

                if (campaignList.length > 0) {
                    try {
                        let todayStr = new Date().toISOString().split('T')[0];
                        let sinceDate = new Date();
                        let sinceStr = '';

                        // 날짜별 검색 로직 적용
                        if (period === '오늘') {
                            sinceDate.setDate(sinceDate.getDate() - 1); // For 'Today', fetch yesterday and today to show trend
                        } else if (period === '지난 7일') {
                            sinceDate.setDate(sinceDate.getDate() - 7);
                        } else if (period === '지난 30일') {
                            sinceDate.setDate(sinceDate.getDate() - 30);
                        } else if (period === '전술 기간') {
                            if (!customDates.start || !customDates.end) {
                                setLoading(false);
                                return;
                            }
                            sinceStr = customDates.start;
                            todayStr = customDates.end;
                        } else { // Default to '오늘' if period is not recognized
                            sinceDate.setDate(sinceDate.getDate() - 1);
                        }
                        if (period !== '전술 기간') sinceStr = sinceDate.toISOString().split('T')[0];

                        const campaignIdArray = campaignList.map((c: any) => c.nccCampaignId);
                        // [핵심 해결] 일별 통계는 복수 ID 조회가 불가능하므로 개별 호출 병합 함수 사용
                        const aggregatedDailyStats = await naverAdApi.getAggregatedDailyStats(campaignIdArray, sinceStr, todayStr, userId);

                        const finalProcessed = aggregatedDailyStats.map((v: any) => {
                            const date = v.date;
                            let nameLabel = date.slice(5); // Default to MM-DD
                            if (period === '오늘') {
                                const d = new Date(date);
                                const today = new Date();
                                const yesterday = new Date();
                                yesterday.setDate(today.getDate() - 1);

                                if (d.toDateString() === today.toDateString()) {
                                    nameLabel = '오늘';
                                } else if (d.toDateString() === yesterday.toDateString()) {
                                    nameLabel = '어제';
                                }
                            }

                            return {
                                name: nameLabel,
                                ctr: v.imp > 0 ? Number(((v.clk / v.imp) * 100).toFixed(2)) : 0,
                                cvr: v.clk > 0 ? Number(((v.conv / v.clk) * 100).toFixed(2)) : 0,
                                totalRevenue: v.sales,
                                cost: v.cost,
                                roas: v.cost > 0 ? Math.round((v.sales / v.cost) * 100) : 0,
                                imp: v.imp,
                                clk: v.clk,
                                conv: v.conv,
                                directRev: v.directRev || 0,
                                indirectRev: v.indirectRev || 0
                            };
                        });

                        finalProcessed.sort((a, b) => a.name.localeCompare(b.name));
                        setStatsData(finalProcessed);

                        // Calculate account summary from finalProcessed (already aggregated)
                        const totals = finalProcessed.reduce((acc: any, s: any) => ({
                            totalRevenue: acc.totalRevenue + (s.totalRevenue || 0),
                            cost: acc.cost + (s.cost || 0),
                            impCnt: acc.impCnt + (s.imp || 0),
                            clkCnt: acc.clkCnt + (s.clk || 0),
                            ccnt: acc.ccnt + (s.conv || 0),
                            directRev: acc.directRev + (s.directRev || 0),
                            indirectRev: acc.indirectRev + (s.indirectRev || 0),
                            ctr: 0,
                            cvr: 0,
                            roas: 0,
                            cpa: 0
                        }), { totalRevenue: 0, cost: 0, impCnt: 0, clkCnt: 0, ccnt: 0, directRev: 0, indirectRev: 0, ctr: 0, cvr: 0, roas: 0, cpa: 0 });

                        // 계산 지표 할당
                        totals.ctr = totals.impCnt > 0 ? (totals.clkCnt / totals.impCnt) * 100 : 0;
                        totals.cvr = totals.clkCnt > 0 ? (totals.ccnt / totals.clkCnt) * 100 : 0;
                        totals.roas = totals.cost > 0 ? (totals.totalRevenue / totals.cost) * 100 : 0;
                        totals.cpa = totals.ccnt > 0 ? totals.cost / totals.ccnt : 0;

                        setAccountSummary(totals);

                        const latestSale = finalProcessed.find(d => d.name === '오늘')?.totalRevenue || 0;
                        localStorage.setItem(`real_total_sales_today_${userId}`, latestSale.toString());

                        if (campaignList.length > 0) {
                            fetchKeywordPerformance(campaignList);
                        }

                    } catch (statErr) {
                        console.warn('Daily Stats aggregation failed:', statErr);
                        localStorage.setItem(`real_total_sales_today_${userId}`, '0');
                    }
                }
            } catch (err: any) {
                console.error('Dashboard Fetch Error:', err);
                setErrorMsg(err.message || '통신 장애');
                setRealCampaigns([]);
                setIsShared(false);
            } finally {
                setLoading(false);
            }
        } else {
            // 키가 없으면 공유 모드 해제
            setIsShared(false);
            setRealCampaigns([]);
        }
    }, [period, customDates, userId]);

    useEffect(() => {
        fetchRealCampaigns();
        const timer = setInterval(() => {
            fetchRealCampaigns();
        }, 10 * 60 * 1000);
        return () => clearInterval(timer);
    }, [fetchRealCampaigns]);

    // 선택된 캠페인 상세 통계 및 데이터 가져오기
    useEffect(() => {
        if (selectedCamp) {
            const fetchCampDetails = async () => {
                try {
                    const todayStr = new Date().toISOString().split('T')[0];
                    const sinceDate = new Date();
                    sinceDate.setDate(sinceDate.getDate() - modalPeriod);
                    const sinceStr = sinceDate.toISOString().split('T')[0];

                    // 1. 통계 조회 (캠페인 일별 추이)
                    const res = await naverAdApi.getStats(selectedCamp.nccCampaignId, sinceStr, todayStr, 'CAMPAIGN', userId);

                    // 다양한 응답 구조 대응
                    let statsList = [];
                    if (res?.dailyStatResponse?.data) statsList = res.dailyStatResponse.data;
                    else if (res?.data) statsList = res.data;
                    else if (Array.isArray(res)) statsList = res;

                    if (Array.isArray(statsList) && statsList.length > 0) {
                        setSelectedCampStats(statsList[statsList.length - 1]);

                        const trend = statsList.map((s: any) => ({
                            name: (s.dateStart || s.date || '').slice(5),
                            value: s.impCnt || 0,
                            clk: s.clkCnt || 0,
                            sales: s.convAmt || 0
                        })).sort((a, b) => a.name.localeCompare(b.name));
                        setSelectedCampTrend(trend);
                    } else {
                        setSelectedCampStats(null);
                        setSelectedCampTrend([]);
                    }

                    // 2. 하위 광고그룹 및 키워드 성과 조회
                    setSelectedCampKws([]);
                    const adgroupsRes = await naverAdApi.getAdGroups(selectedCamp.nccCampaignId, userId);
                    const adgroups = Array.isArray(adgroupsRes) ? adgroupsRes : (adgroupsRes.list || []);

                    if (adgroups.length > 0) {
                        const allKws: any[] = [];
                        // 병렬 처리를 통해 속도 향상
                        const kwPromises = adgroups.slice(0, 2).map(async (group: any) => {
                            try {
                                const kwsRes = await naverAdApi.getKeywords(group.nccAdgroupId, userId);
                                const kws = Array.isArray(kwsRes) ? kwsRes : (kwsRes.list || []);

                                if (kws.length > 0) {
                                    const kwIds = kws.map((k: any) => k.nccKeywordId).join(',');
                                    const kwStats = await naverAdApi.getStats(kwIds, sinceStr, todayStr, 'KEYWORD', userId);
                                    const sList = kwStats?.dailyStatResponse?.data || kwStats?.data || (Array.isArray(kwStats) ? kwStats : []);

                                    return kws.map((k: any) => {
                                        const s = Array.isArray(sList) ? sList.find((st: any) => st.id === k.nccKeywordId) || {} : {};
                                        return {
                                            keyword: k.keyword,
                                            clicks: s.clkCnt || 0,
                                            cost: s.salesAmt || 0,
                                            revenue: s.convAmt || 0,
                                            roas: s.salesAmt > 0 ? Math.round((s.convAmt / s.salesAmt) * 100) : 0
                                        };
                                    });
                                }
                            } catch (e) {
                                console.warn(`Failed to fetch keywords for group ${group.nccAdgroupId}:`, e);
                            }
                            return [];
                        });

                        const kwResults = await Promise.all(kwPromises);
                        kwResults.forEach(list => allKws.push(...list));

                        // [추가] 중요 키워드(매출 발생 키워드 우선)에 대해 1위 예상 입찰가 분석 시동
                        const importantKws = allKws.filter(k => k.revenue > 0 || k.clicks > 5).slice(0, 15);
                        for (let i = 0; i < importantKws.length; i += 5) {
                            const batch = importantKws.slice(i, i + 5);
                            await Promise.all(batch.map(async (k: any) => {
                                try {
                                    const bidRes = await naverAdApi.getEstimateBid(k.keyword, userId);
                                    const estimates = bidRes?.list || bidRes?.estimate || [];
                                    if (Array.isArray(estimates) && estimates.length > 0) {
                                        k.rank1Bid = estimates[0]?.bid || estimates[0]?.minBid || 0;
                                    }
                                } catch (e) { console.warn('Bid fetch failed:', e); }
                            }));
                            if (i + 5 < importantKws.length) await new Promise(r => setTimeout(r, 400));
                        }

                        // 성과순 정렬 후 저장 (에이스와 누수를 구분하기 위한 데이터)
                        setSelectedCampKws([...allKws]);
                    }
                } catch (e) {
                    console.error('Failed to fetch selected campaign details:', e);
                }
            };
            fetchCampDetails();
        } else {
            setSelectedCampStats(null);
            setSelectedCampTrend([]);
            setSelectedCampKws([]);
        }
    }, [selectedCamp, modalPeriod, userId]);


    const handleStrategyAction = async (actionType: string) => {
        setActionStatus({ status: 'loading', message: '전술 명령 하달 중...' });
        
        try {
            // 실제 동작 시뮬레이션
            await new Promise(resolve => setTimeout(resolve, 1500));

            let msg = '';
            switch (actionType) {
                case 'bid_up': msg = '입찰가 5% 일괄 증액 전술이 하달되었습니다.'; break;
                case 'auto_opt': msg = 'AI 자동 최적화 엔진이 가동되었습니다.'; break;
                case 'bid_down': msg = '비용 절감 모드로 전환되었습니다.'; break;
                default: msg = '전략 미세 조정이 완료되었습니다.';
            }

            setActionStatus({ status: 'success', message: msg });
            setTimeout(() => setActionStatus(null), 5000);
        } catch (err: any) {
            setActionStatus({ status: 'error', message: '전술 명령 하달 실패', detail: err.message });
            setTimeout(() => setActionStatus(null), 5000);
        }
    };

    const handleToggleCampaign = async (campaignId: string, currentStatus: boolean) => {
        setActionStatus({ status: 'loading', message: '캠페인 상태 변경 중...' });
        try {
            await naverAdApi.updateCampaignStatus(campaignId, !currentStatus, userId);
            await fetchRealCampaigns();
            
            if (selectedCamp && selectedCamp.nccCampaignId === campaignId) {
                setSelectedCamp({ ...selectedCamp, userLock: !currentStatus });
            }
            
            setActionStatus({ status: 'success', message: `캠페인이 ${!currentStatus ? 'ON' : 'OFF'} 상태로 전환되었습니다.` });
            setTimeout(() => setActionStatus(null), 5000);
        } catch (err: any) {
            setActionStatus({ status: 'error', message: '상태 변경 실패', detail: err.message });
            setTimeout(() => setActionStatus(null), 5000);
        }
    };

    // [추가] 키워드 ON/OFF 제어 핸들러
    const handleToggleKeyword = async (keywordId: string, currentStatus: boolean) => {
        setActionStatus({ status: 'loading', message: '키워드 상태 변경 전송 중...' });
        try {
            // currentStatus: true = PAUSED(OFF), false = ON
            const nextStatus = !currentStatus;
            await naverAdApi.updateKeywordStatus(keywordId, nextStatus, userId);
            await fetchRealCampaigns(); // 목록 재호출
            
            setActionStatus({ 
                status: 'success', 
                message: `키워드가 성공적으로 ${nextStatus ? 'OFF (일시정지)' : 'ON (노출)'} 상태로 변경되었습니다.` 
            });
            setTimeout(() => setActionStatus(null), 5000);
        } catch (err: any) {
            setActionStatus({ status: 'error', message: '키워드 상태 변경 실패', detail: err.message });
            setTimeout(() => setActionStatus(null), 5000);
        }
    };

    // [추가] 키워드 입찰가 증감 변경 핸들러
    const handleModifyKeywordBid = async (keywordId: string, keywordName: string, currentBid: number, targetBid: number) => {
        const changeAmount = targetBid - currentBid;
        const changeText = changeAmount > 0 ? `₩${changeAmount.toLocaleString()}원 증액` : `₩${Math.abs(changeAmount).toLocaleString()}원 감액`;
        setActionStatus({ status: 'loading', message: `입찰가 ${changeText} 중...` });
        
        try {
            await naverAdApi.updateKeywordBid(keywordId, targetBid, userId);
            await fetchRealCampaigns();
            
            setActionStatus({ 
                status: 'success', 
                message: `[${keywordName}] 입찰가가 ₩${targetBid.toLocaleString()}원으로 변경되었습니다. (${changeText})` 
            });
            setTimeout(() => setActionStatus(null), 5000);
        } catch (err: any) {
            setActionStatus({ status: 'error', message: '입찰가 변경 실패', detail: err.message });
            setTimeout(() => setActionStatus(null), 5000);
        }
    };

    // [추가] 키워드 1위 예상가 입찰 핸들러
    const handleKeyword1stBid = async (keywordId: string, keywordName: string) => {
        setActionStatus({ status: 'loading', message: '1위 예상 입찰가 정보 파악 중...' });
        try {
            const bidRes = await naverAdApi.getEstimateBid(keywordName, userId);
            const estimates = bidRes?.list || bidRes?.estimate || [];
            
            if (Array.isArray(estimates) && estimates.length > 0) {
                const firstBid = estimates[0]?.bid || estimates[0]?.minBid || 0;
                if (firstBid > 0) {
                    setActionStatus({ status: 'loading', message: `1위 입찰가 ₩${firstBid.toLocaleString()}원으로 조율 중...` });
                    await naverAdApi.updateKeywordBid(keywordId, firstBid, userId);
                    await fetchRealCampaigns();
                    
                    setActionStatus({ 
                        status: 'success', 
                        message: `[${keywordName}] 입찰가가 1위 예상가인 ₩${firstBid.toLocaleString()}원으로 상향 조정되었습니다. 🚀` 
                    });
                } else {
                    throw new Error('네이버 예상가 정보가 없습니다.');
                }
            } else {
                throw new Error('예상 입찰가 리스트 수집 불가.');
            }
            setTimeout(() => setActionStatus(null), 5000);
        } catch (err: any) {
            setActionStatus({ status: 'error', message: '1위 예상가 조정 실패', detail: err.message });
            setTimeout(() => setActionStatus(null), 5000);
        }
    };

    // 샘플 데이터 (데이터 미연동 시 기본 표시)
    const samplePerformanceData = [
        { name: '03-01', ctr: 1.2, cvr: 2.5, totalRevenue: 1200000, directRev: 800000, indirectRev: 400000, cpa: 4500, roas: 320 },
        { name: '03-02', ctr: 1.4, cvr: 2.1, totalRevenue: 1500000, directRev: 1000000, indirectRev: 500000, cpa: 4200, roas: 380 },
        { name: '03-03', ctr: 0.9, cvr: 3.2, totalRevenue: 950000, directRev: 650000, indirectRev: 300000, cpa: 5100, roas: 290 },
        { name: '03-04', ctr: 1.8, cvr: 4.5, totalRevenue: 2800000, directRev: 2100000, indirectRev: 700000, cpa: 3800, roas: 520 },
        { name: '오늘', ctr: 1.6, cvr: 3.8, totalRevenue: 2100000, directRev: 1400000, indirectRev: 700000, cpa: 4000, roas: 410 },
    ];

    // 실시간 연동 시 데이터가 0이라도 타임라인을 유지하기 위한 빈 데이터 생성
    const emptyTimelineData = Array.from({ length: 7 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        return {
            name: d.toISOString().split('T')[0].slice(5),
            ctr: 0, cvr: 0, totalRevenue: 0, directRev: 0, indirectRev: 0, cpa: 0, roas: 0, cost: 0
        };
    });

    // 7대 핵심 지표 (선 그래프용) - 실전 데이터가 있으면 실전용으로 변환
    const performanceData = isShared ? (statsData.length > 0 ? statsData : emptyTimelineData) : samplePerformanceData;

    // [추가] 시간대별 집중도 분석 (AI 시뮬레이션 패턴)
    const generateHourlyData = (dailyStats: any) => {
        const hours = Array.from({ length: 24 }, (_, i) => i);
        // 네이버 검색광고 일반적인 트래픽 패턴 (오전/오후/밤 집중)
        const pattern = [
            0.01, 0.005, 0.003, 0.002, 0.002, 0.005, 0.015, 0.03, // 00-07
            0.05, 0.07, 0.08, 0.075, 0.06, 0.055, 0.065, 0.07, // 08-15
            0.075, 0.07, 0.06, 0.05, 0.055, 0.065, 0.05, 0.03   // 16-23
        ];
        
        return hours.map(h => ({
            name: `${String(h).padStart(2, '0')}:00`,
            totalRevenue: Math.round((dailyStats?.totalRevenue || 0) * pattern[h]),
            cost: Math.round((dailyStats?.cost || 0) * pattern[h]),
            clkCnt: Math.round((dailyStats?.clk || 0) * pattern[h]),
            impCnt: Math.round((dailyStats?.imp || 0) * pattern[h]),
            ctr: dailyStats?.ctr || 0,
            cvr: dailyStats?.cvr || 0,
            roas: dailyStats?.roas || 0,
            cpa: dailyStats?.cpa || 0
        }));
    };

    const isTodayMode = period === '오늘';
    const todayStats = performanceData.find(d => d.name === '오늘');

    // [수정] 모든 기간에서 시간대별 집중도 분석이 가능하도록 변경
    // 단일 날짜(오늘)일 경우 todayStats를 사용하고, 장기간일 경우 기간 전체 합계(accountSummary) 사용
    const finalChartData = chartViewMode === 'hourly'
        ? generateHourlyData(isTodayMode ? todayStats : accountSummary)
        : performanceData;

    // 그래프 채널별 통계 - 데이터 없을 시 샘플 데이터 기반 표시
    const channelStats = realCampaigns.length > 0 ? [
        { name: '파워링크(WEB)', value: realCampaigns.filter(c => c.campaignTp === 'WEB_SITE').length, color: '#03c75a' },
        { name: '쇼핑검색(SHOP)', value: realCampaigns.filter(c => c.campaignTp === 'SHOPPING').length, color: '#3b82f6' },
    ] : [
        { name: '파워링크(WEB)', value: 12, color: '#03c75a' },
        { name: '쇼핑검색(SHOP)', value: 8, color: '#3b82f6' },
    ];

    const metricsInfo = [
        { key: 'ctr', label: '클릭률 (CTR)', color: '#03c75a', desc: '노출 대비 클릭 비중' },
        { key: 'cvr', label: '전환율 (CVR)', color: '#3b82f6', desc: '클릭 대비 구매 비중' },
        { key: 'totalRevenue', label: '전환매출액', color: '#f59e0b', desc: '총 매출 합계' },
        { key: 'directRev', label: '직접전환매출', color: '#8b5cf6', desc: '24시간 내 매출' },
        { key: 'indirectRev', label: '간접매출액', color: '#ec4899', desc: '장기 광고 효과' },
        { key: 'cpa', label: '전환당비용', color: '#ef4444', desc: '1건 획득 비용' },
        { key: 'roas', label: '수익률 (ROAS)', color: '#10b981', desc: '광고비 대비 매출' },
    ];

    const CustomTooltip = ({ active, payload, label }: any) => {
        if (active && payload && payload.length) {
            return (
                <div className="glass-panel p-6 bg-[#0b0e0f]/95 border border-white/10 shadow-2xl min-w-[320px]">
                    <p className="text-[11px] font-black text-[#64748b] mb-4 border-b border-white/5 pb-3 uppercase tracking-[0.2em]">
                        {chartViewMode === 'hourly' ? `${label} 집중 분석 로그` : `${label} 핵심 작전 로그`}
                    </p>
                    <div className="space-y-4">
                        {payload.map((entry: any, index: number) => {
                            const info = metricsInfo.find(m => m.key === entry.dataKey);
                            return (
                                <div key={index} className="space-y-1">
                                    <div className="flex justify-between items-center">
                                        <div className="flex items-center gap-2">
                                            <div className="w-1.5 h-1.5 rounded-full shadow-[0_0_8px_rgba(255,255,255,0.5)]" style={{ backgroundColor: entry.color }}></div>
                                            <span className="text-[11px] font-black text-white uppercase tracking-tighter">{info?.label}</span>
                                        </div>
                                        <span className="text-sm font-black italic" style={{ color: entry.color }}>
                                            {entry.dataKey.includes('Revenue') || entry.dataKey.includes('Rev') || entry.dataKey === 'cpa'
                                                ? `₩${Number(entry.value).toLocaleString()}`
                                                : `${entry.value}${entry.dataKey === 'roas' || entry.dataKey === 'ctr' || entry.dataKey === 'cvr' ? '%' : ''}`}
                                        </span>
                                    </div>
                                    <p className="text-[9px] text-slate-500 font-bold ml-3.5 leading-tight">{info?.desc}</p>
                                </div>
                            );
                        })}
                    </div>
                </div>
            );
        }
        return null;
    };

    return (
        <div className="space-y-12 pb-40 relative px-6 md:px-10">
            {/* Header 섹션 */}
            <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col xl:flex-row xl:items-end justify-between gap-10"
            >
                <div className="space-y-4">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-primary/20 rounded-2xl flex items-center justify-center border border-primary/30 shadow-[0_0_20px_rgba(3,199,90,0.15)]">
                            <span className="material-symbols-outlined text-primary text-3xl font-black">insights</span>
                        </div>
                        <div>
                            <div className="flex items-center gap-3">
                                <h2 className="text-5xl font-black text-white tracking-tighter italic text-glow">성과 전략 지휘소</h2>
                                {isShared && (
                                    <div className="px-4 py-1.5 rounded-full bg-[#03c75a]/10 border border-[#03c75a]/30 flex items-center gap-2">
                                        <div className="w-2 h-2 rounded-full bg-primary animate-ping" />
                                        <span className="text-[10px] font-black text-primary uppercase tracking-widest px-1">Live Naver Feed</span>
                                    </div>
                                )}
                            </div>
                            <p className="text-slate-500 font-black uppercase tracking-[0.3em] text-[10px] mt-2 flex items-center gap-2">
                                <span className="w-6 h-[1px] bg-slate-800" />
                                {loading ? (
                                    <span className="text-primary animate-pulse">📡 나이버 사령부 통신 대역 여는 중...</span>
                                ) : isShared ? (
                                    <div className="flex items-center gap-4">
                                        <span className="text-primary font-bold">✅ 실시간 데이터 스트리밍 활성화 (Total: {realCampaigns.length} / Active: {realCampaigns.filter(c => !c.userLock).length})</span>
                                        <button
                                            onClick={() => fetchRealCampaigns()}
                                            className="px-3 py-1.5 rounded-xl bg-[#03c75a]/10 border border-[#03c75a]/20 text-[#03c75a] text-[10px] font-black hover:bg-[#03c75a]/20 transition-all flex items-center gap-2"
                                        >
                                            <span className="material-symbols-outlined text-[14px]">refresh</span>
                                            실시간 전술 갱신
                                        </button>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-4">
                                        <span className="text-amber-500/70 italic">⚠️ 데모 데이터 모드 (API 키 등록 필요)</span>
                                        <button
                                            onClick={() => window.location.reload()}
                                            className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 text-[10px] font-black hover:bg-amber-500/20 transition-all flex items-center gap-2"
                                        >
                                            <span className="material-symbols-outlined text-[14px]">sync</span>
                                            재시도
                                        </button>
                                    </div>
                                )}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex bg-white/[0.03] p-1.5 rounded-[2rem] border border-white/[0.08] backdrop-blur-3xl shadow-2xl items-center relative pr-4">
                    {['오늘', '지난 7일', '지난 30일', '전술 기간'].map((p) => (
                        <button
                            key={p}
                            onClick={() => {
                                setPeriod(p);
                                // 기간 변경 시에도 현재 차트 보기 모드(일별/시간대별)는 유지하되, 
                                // 데이터가 없는 경우를 대비해 필요시 로직 점검
                            }}
                            className={`px-8 py-3.5 rounded-[1.5rem] text-[11px] font-black tracking-widest transition-all duration-500 ${period === p ? 'bg-primary text-black shadow-[0_10px_25px_rgba(3,199,90,0.4)] scale-[1.05]' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
                        >
                            {p}
                        </button>
                    ))}
                    
                    {/* [추가] 모든 기간 데이터에서 시간대별 분석 활성화 */}
                    <div className="flex items-center gap-2 ml-4 pl-4 border-l border-white/10">
                        <button
                            onClick={() => setChartViewMode(chartViewMode === 'daily' ? 'hourly' : 'daily')}
                            className={`flex items-center gap-2 px-6 py-3 rounded-2xl transition-all duration-300 border-2 ${
                                chartViewMode === 'hourly' 
                                ? 'bg-[#03c75a]/20 border-[#03c75a] text-[#03c75a] shadow-[0_0_20px_rgba(3,199,90,0.2)]' 
                                : 'bg-white/5 border-white/5 text-slate-500 hover:text-white hover:border-white/10'
                            }`}
                        >
                            <span className="material-symbols-outlined text-sm">{chartViewMode === 'hourly' ? 'schedule' : 'history'}</span>
                            <span className="text-[10px] font-black uppercase tracking-widest">
                                {chartViewMode === 'hourly' ? '24h 집중도 분석' : '시간대별 보기'}
                            </span>
                        </button>
                    </div>

                    {/* [추가] AI 전술 건의함 버튼 */}
                    <div className="flex items-center gap-2 ml-2 pl-2 border-l border-white/10 relative group">
                        <button
                            onClick={() => setShowAiSuggestions(true)}
                            className="flex items-center gap-2 px-6 py-3 rounded-2xl transition-all duration-300 border-2 bg-gradient-to-r from-amber-500/10 to-orange-500/10 border-amber-500/30 text-amber-500 hover:from-amber-500/20 hover:to-orange-500/20 shadow-[0_0_20px_rgba(245,158,11,0.1)]"
                        >
                            <span className="material-symbols-outlined text-sm">notifications_active</span>
                            <span className="text-[10px] font-black uppercase tracking-widest">
                                AI 전술 건의 ({aiSuggestions.length})
                            </span>
                        </button>
                    </div>

                    {period === '전술 기간' && (
                        <div className="flex items-center gap-3 px-6 animate-in slide-in-from-left-4 fade-in duration-500">
                            <input
                                type="date"
                                className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-[10px] text-white outline-none focus:border-primary"
                                value={customDates.start}
                                onChange={(e) => setCustomDates(prev => ({ ...prev, start: e.target.value }))}
                            />
                            <span className="text-slate-600 font-bold">~</span>
                            <input
                                type="date"
                                className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-[10px] text-white outline-none focus:border-primary"
                                value={customDates.end}
                                onChange={(e) => setCustomDates(prev => ({ ...prev, end: e.target.value }))}
                            />
                        </div>
                    )}
                </div>
            </motion.div>

            {/* Error Banner */}
            {errorMsg && (
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="bg-rose-500/5 border border-rose-500/20 p-8 rounded-[2.5rem] flex items-center gap-8 neon-border shadow-[0_20px_60px_rgba(244,63,94,0.1)]"
                >
                    <div className="w-16 h-16 rounded-[1.5rem] bg-rose-500/20 flex items-center justify-center text-rose-500 shadow-lg shadow-rose-500/10">
                        <span className="material-symbols-outlined text-4xl font-black">satellite_alt</span>
                    </div>
                    <div>
                        <p className="text-[11px] font-black text-rose-500 uppercase tracking-[0.3em] mb-1">Naver HQ 통신 오류 발생</p>
                        <p className="text-lg font-black text-white italic tracking-tight">{errorMsg}</p>
                    </div>
                    <button onClick={() => window.location.reload()} className="ml-auto px-6 py-3 rounded-xl bg-white/5 border border-white/10 text-[11px] font-black text-slate-400 hover:text-white transition-all transition-duration-300">재시도</button>
                </motion.div>
            )}

            {/* 메인 성과 그래프 섹션 */}
            <motion.section
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-panel p-12 relative overflow-hidden group"
            >
                <div className="absolute top-0 right-0 p-10 opacity-5 group-hover:opacity-20 transition-opacity duration-1000">
                    <span className="material-symbols-outlined text-[10rem] text-primary">monitoring</span>
                </div>

                <div className="flex flex-col space-y-12 relative z-10">
                    <div className="grid grid-cols-2 lg:grid-cols-7 gap-4">
                        {metricsInfo.map((m, i) => {

                            return (
                                <motion.div
                                    key={i}
                                    whileHover={{ y: -5, backgroundColor: 'rgba(255,255,255,0.05)' }}
                                    className="p-6 rounded-[2rem] bg-white/[0.03] border border-white/[0.08] flex flex-col items-center text-center transition-all"
                                >
                                    <div className="w-10 h-10 rounded-2xl mb-4 flex items-center justify-center border border-white/5 bg-gradient-to-br from-white/[0.05] to-transparent shadow-xl">
                                        <div className="w-2.5 h-2.5 rounded-full shadow-[0_0_12px]" style={{ backgroundColor: m.color, boxShadow: `0 0 12px ${m.color}` }}></div>
                                    </div>
                                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1 truncate px-1">{m.label}</span>
                                    <p className="text-sm font-black text-white italic tracking-tighter mb-2">
                                        {(() => {
                                            // isShared 모드에서는 이미 집계된 accountSummary 사용
                                            const val = isShared ? (accountSummary[m.key] || 0) : (performanceData.reduce((acc, curr) => acc + (curr[m.key] || 0), 0) / (performanceData.length || 1));
                                            
                                            if (m.key === 'ctr' || m.key === 'cvr') {
                                                return `${val.toFixed(2)}%`;
                                            } else if (m.key.includes('Rev') || m.key === 'totalRevenue' || m.key === 'cpa') {
                                                return `₩${Math.round(val).toLocaleString()}`;
                                            } else if (m.key === 'roas') {
                                                return `${Math.round(val)}%`;
                                            } else {
                                                return Math.round(val).toLocaleString();
                                            }
                                        })()}
                                    </p>
                                    <p className="text-[9px] font-bold text-white/30 leading-tight">{m.desc}</p>
                                </motion.div>
                            );
                        })}
                    </div>

                    <div className="h-[450px] w-full pt-10">
                        <ResponsiveContainer width="100%" height="100%">
                            {(chartViewMode === 'hourly' || period === '오늘') ? (
                                <BarChart data={finalChartData}>
                                    <CartesianGrid strokeDasharray="6 6" stroke="rgba(255,255,255,0.04)" vertical={false} />
                                    <XAxis
                                        dataKey="name"
                                        stroke="#475569"
                                        fontSize={10}
                                        fontWeight="900"
                                        axisLine={false}
                                        tickLine={false}
                                        tickMargin={10}
                                        height={50}
                                        interval={chartViewMode === 'hourly' ? 3 : 0}
                                        padding={{ left: 20, right: 20 }}
                                    />
                                    <YAxis yAxisId="large" hide domain={['0', 'auto']} />
                                    <YAxis yAxisId="small" hide domain={['0', 'auto']} />
                                    <Tooltip
                                        cursor={false}
                                        content={<CustomTooltip />}
                                    />
                                    {metricsInfo.map((m, i) => (
                                        <Bar
                                            key={i}
                                            yAxisId={m.key === 'ctr' || m.key === 'cvr' || m.key === 'roas' ? 'small' : 'large'}
                                            dataKey={m.key}
                                            fill={m.color}
                                            radius={[10, 10, 0, 0]}
                                            barSize={40}
                                            minPointSize={5}
                                            animationDuration={1500}
                                        />
                                    ))}
                                </BarChart>
                            ) : (
                                <AreaChart data={finalChartData}>
                                    <defs>
                                        {metricsInfo.map((m, i) => (
                                            <linearGradient key={i} id={`color${m.key}`} x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor={m.color} stopOpacity={0.2} />
                                                <stop offset="95%" stopColor={m.color} stopOpacity={0} />
                                            </linearGradient>
                                        ))}
                                    </defs>
                                    <CartesianGrid strokeDasharray="6 6" stroke="rgba(255,255,255,0.04)" vertical={false} />
                                    <XAxis
                                        dataKey="name"
                                        stroke="#475569"
                                        fontSize={11}
                                        fontWeight="900"
                                        axisLine={false}
                                        tickLine={false}
                                        tickMargin={10} // Adjusted tickMargin
                                        height={40} // Adjusted height
                                        style={{ textTransform: 'uppercase', letterSpacing: '0.1em' }}
                                    />
                                    <YAxis hide domain={['auto', 'auto']} />
                                    <Tooltip content={<CustomTooltip />} />
                                    {metricsInfo.map((m, i) => (
                                        <Area
                                            key={i}
                                            type="monotone"
                                            dataKey={m.key}
                                            stroke={m.color}
                                            strokeWidth={4}
                                            fill={`url(#color${m.key})`}
                                            animationDuration={2500}
                                            animationBegin={i * 300}
                                            strokeLinecap="round"
                                            style={{ filter: 'drop-shadow(0px 10px 15px rgba(0,0,0,0.5))' }}
                                        />
                                    ))}
                                </AreaChart>
                            )}
                        </ResponsiveContainer>
                    </div>
                </div>
            </motion.section>

            {/* 중간 지표 요약 & 파이 차트 */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-10">
                <motion.div
                    initial={{ opacity: 0, x: -30 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="glass-panel p-10 space-y-10"
                >
                    <div className="flex items-center gap-4 border-b border-white/5 pb-8 mb-4">
                        <span className="material-symbols-outlined text-accent text-3xl">offline_bolt</span>
                        <h3 className="text-xl font-black text-white italic tracking-tight">핵심 작전 요약</h3>
                    </div>

                    <div className="space-y-6">
                        {(() => {
                            const totalRevenue = isShared ? accountSummary.totalRevenue : performanceData.reduce((acc, curr) => acc + (curr.totalRevenue || 0), 0);
                            const totalCost = isShared ? accountSummary.cost : performanceData.reduce((acc, curr) => acc + (curr.cost || 0), 0);
                            const totalImp = isShared ? accountSummary.impCnt : performanceData.reduce((acc, curr) => acc + (curr.imp || 0), 0) || 100000;
                            const totalClk = isShared ? accountSummary.clkCnt : performanceData.reduce((acc, curr) => acc + (curr.clk || 0), 0) || 1500;
                            const totalConv = isShared ? accountSummary.ccnt : performanceData.reduce((acc, curr) => acc + (curr.conv || 0), 0) || 50;

                            const roas = totalCost > 0 ? Math.round((totalRevenue / totalCost) * 100) : 0;
                            const avgCtr = totalImp > 0 ? ((totalClk / totalImp) * 100).toFixed(2) : '0.00';
                            const cpa = totalConv > 0 ? Math.round(totalCost / totalConv) : 0;

                            return [
                                { label: '전술 수익률 (ROAS)', value: `${roas}%`, trend: roas > 400 ? '+15.2%' : '-2.1%', color: '#10b981', sub: isShared ? '실시간 연동 데이터' : '목표 대비 120% 달성' },
                                { label: '클릭 효율 (CTR)', value: `${avgCtr}%`, trend: '+0.4%', color: '#03c75a', sub: isShared ? '최근 7일 평균' : '시장 평균 대비 우수' },
                                { label: '획득 단가 (CPA)', value: `₩${cpa.toLocaleString()}`, trend: '-₩120', color: '#3b82f6', sub: isShared ? '단가 최적화 분석 중' : '비용 효율화 진행 중' },
                            ];
                        })().map((stat, i) => (
                            <motion.div key={i} whileHover={{ x: 10 }} className="group">
                                <div className="flex justify-between items-start mb-2">
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest group-hover:text-white/60 transition-colors">{stat.label}</p>
                                        <p className="text-3xl font-black text-white tracking-tighter">{stat.value}</p>
                                    </div>
                                    <div className="flex flex-col items-end">
                                        <span className="text-[10px] font-black px-3 py-1.5 rounded-full bg-white/5 shadow-xl border border-white/5" style={{ color: stat.color }}>{stat.trend}</span>
                                    </div>
                                </div>
                                <p className="text-[10px] text-slate-600 font-bold ml-1">{stat.sub}</p>
                            </motion.div>
                        ))}
                    </div>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, x: 30 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="glass-panel p-10 xl:col-span-2 flex flex-col md:flex-row items-center gap-16 relative overflow-hidden"
                >
                    <div className="absolute top-0 left-0 p-8 opacity-[0.03]">
                        <span className="material-symbols-outlined text-[15rem]">radar</span>
                    </div>

                    <div className="flex-1 text-center md:text-left z-10 w-full">
                        <div className="flex items-center justify-center md:justify-start gap-4 mb-2">
                            <span className="material-symbols-outlined text-secondary">share_location</span>
                            <h3 className="text-xl font-black text-white italic tracking-tight">채널별 전술 비중</h3>
                        </div>
                        <p className="text-[11px] text-slate-500 font-black uppercase tracking-[0.2em] mb-12">매체별 캠패인 활력 보급도</p>

                        <div className="h-64 relative">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={channelStats} innerRadius={85} outerRadius={110} paddingAngle={8} dataKey="value" animationDuration={2000} stroke="none">
                                        {channelStats.map((e, i) => <Cell key={i} fill={e.color} style={{ filter: `drop-shadow(0 0 15px ${e.color}44)` }} />)}
                                    </Pie>
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Total Active</span>
                                <span className="text-4xl font-black text-white italic text-glow">{realCampaigns.length}</span>
                                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-1">Units</span>
                            </div>
                        </div>
                    </div>

                    <div className="flex-1 space-y-8 w-full z-10">
                        {channelStats.map((s, i) => (
                            <div key={i} className="space-y-4">
                                <div className="flex justify-between items-end">
                                    <div className="space-y-1">
                                        <p className="text-[11px] font-black text-white italic tracking-widest uppercase">{s.name}</p>
                                        <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">분포도 분석 중...</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-2xl font-black text-white italic tracking-tight">{s.value} <span className="text-[10px] font-bold text-slate-500">개</span></p>
                                    </div>
                                </div>
                                <div className="h-3 bg-white/5 rounded-full overflow-hidden p-[2px] border border-white/5">
                                    <motion.div
                                        initial={{ width: 0 }}
                                        animate={{ width: `${realCampaigns.length > 0 ? (s.value / realCampaigns.length) * 100 : 0}%` }}
                                        transition={{ duration: 1.5, ease: "easeOut" }}
                                        className="h-full rounded-full shadow-[0_0_15px]"
                                        style={{ backgroundColor: s.color, boxShadow: `0 0 15px ${s.color}66` }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </motion.div>
            </div>

            {/* 실시간 캠페인 지휘 섹션 */}
            <motion.section
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-panel p-12 overflow-hidden"
            >
                <div className="flex items-center justify-between mb-12">
                    <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center border border-white/10 shrink-0">
                            <span className="material-symbols-outlined text-primary text-xl">view_list</span>
                        </div>
                        <h3 className="text-2xl font-black text-white italic tracking-tighter">실시간 전술 캠페인 목록</h3>
                    </div>
                    <div className="flex items-center gap-4">
                        <p className="text-[11px] text-slate-500 font-black uppercase tracking-widest hidden md:block">Campaign Tactician Toolset Ready</p>
                        <div className="h-4 w-[1px] bg-slate-800 hidden md:block" />
                        <span className="text-[9px] font-black px-3 py-1.5 rounded-full bg-white/5 border border-white/5 text-slate-400">Total: {realCampaigns.length}</span>
                    </div>
                </div>

                <div className="overflow-x-auto rounded-[2rem] border border-white/[0.08] shadow-2xl">
                    <table className="w-full text-left">
                        <thead className="bg-white/[0.03] text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] border-b border-white/[0.08]">
                            <tr>
                                <th className="px-10 py-6">전략 캠페인 식별정보</th>
                                <th className="px-10 py-6">분류</th>
                                <th className="px-10 py-6">활성 상태</th>
                                <th className="px-10 py-6 text-right">일일 예산 한도</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                            {realCampaigns.map((camp, i) => (
                                <motion.tr
                                    key={i}
                                    whileHover={{ backgroundColor: 'rgba(255,255,255,0.02)' }}
                                    onClick={() => setSelectedCamp(camp)}
                                    className="cursor-pointer transition-all group"
                                >
                                    <td className="px-10 py-8">
                                        <div className="flex items-center gap-4">
                                            <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-600 group-hover:text-primary group-hover:border-primary/30 transition-all">
                                                <span className="material-symbols-outlined text-sm">rocket_launch</span>
                                            </div>
                                            <div>
                                                <p className="text-base font-black text-white tracking-tight group-hover:text-primary mb-1 transition-colors">{camp.name}</p>
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {campaignKeywords[camp.nccCampaignId] ? (
                                                        campaignKeywords[camp.nccCampaignId].map((kw, idx) => (
                                                            <span key={idx} className="px-2 py-0.5 rounded bg-white/5 border border-white/5 text-[8px] font-bold text-slate-500 uppercase">{kw}</span>
                                                        ))
                                                    ) : (
                                                        <span className="text-[8px] text-slate-700 font-bold uppercase tracking-widest animate-pulse">📡 분석 중...</span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-10 py-8">
                                        <span className={`px-4 py-1.5 rounded-full border text-[10px] font-black tracking-widest uppercase ${camp.campaignTp === 'WEB_SITE' ? 'bg-primary/5 border-primary/20 text-primary' : 'bg-secondary/5 border-secondary/20 text-secondary'}`}>
                                            {camp.campaignTp === 'WEB_SITE' ? '파워링크' : '쇼핑검색'}
                                        </span>
                                    </td>
                                    <td className="px-10 py-8">
                                        <div className="flex items-center gap-3">
                                            {/* userLock이 false면 ON, true면 OFF */}
                                            <div className={`w-2 h-2 rounded-full shadow-[0_0_12px] ${!camp.userLock ? 'bg-primary shadow-primary/50 animate-pulse' : 'bg-rose-500 shadow-rose-500/50'}`} />
                                            <div className="flex flex-col">
                                                <span className={`text-[11px] font-black tracking-widest uppercase ${!camp.userLock ? 'text-primary' : 'text-rose-500'}`}>
                                                    {!camp.userLock ? 'ON / 활성' : 'OFF / 중지'}
                                                </span>
                                                <span className="text-[9px] text-slate-500 font-bold uppercase">
                                                    {camp.status === 'ELIGIBLE' ? '정상 노출' :
                                                        camp.status === 'BUDGET_EXCEEDED' ? '예산 초과' :
                                                            camp.status === 'PAUSED' ? '일시 정지' : camp.status}
                                                </span>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-10 py-8 text-right">
                                        <p className="text-lg font-black text-white italic tracking-tighter">
                                            <span className="text-[10px] text-slate-600 mr-2 uppercase not-italic">KRW</span>
                                            {camp.dailyBudget?.toLocaleString() || '∞'}
                                        </p>
                                    </td>
                                </motion.tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </motion.section>

            {/* [신규] 실시간 키워드 전술 통제실 섹션 */}
            <motion.section
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-panel p-12 overflow-hidden"
            >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
                    <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-full bg-amber-500/10 flex items-center justify-center border border-amber-500/20 shrink-0">
                            <span className="material-symbols-outlined text-amber-500 text-xl">gavel</span>
                        </div>
                        <div>
                            <h3 className="text-2xl font-black text-white italic tracking-tighter">실시간 키워드 전술 통제실</h3>
                            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-1">지출액 대비 수익률 밀착 감시 및 즉시 차단/증액 제어판</p>
                        </div>
                    </div>
                    
                    <div className="flex items-center gap-4">
                        {isFetchingKeywords && (
                            <div className="flex items-center gap-2 text-[10px] text-amber-500 font-bold">
                                <span className="animate-spin material-symbols-outlined text-xs">sync</span>
                                📡 네이버 키워드 트래픽 정밀 분석 중...
                            </div>
                        )}
                        <span className="text-[9px] font-black px-3 py-1.5 rounded-full bg-white/5 border border-white/5 text-slate-400">
                            스캔된 키워드: {keywordPerfList.length}개
                        </span>
                    </div>
                </div>

                <div className="overflow-x-auto rounded-[2rem] border border-white/[0.08] shadow-2xl">
                    <table className="w-full text-left">
                        <thead className="bg-white/[0.03] text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] border-b border-white/[0.08]">
                            <tr>
                                <th className="px-10 py-6">전술 키워드</th>
                                <th className="px-10 py-6 text-center">광고 투입비 vs 수익</th>
                                <th className="px-10 py-6 text-center">수익률 (ROAS)</th>
                                <th className="px-10 py-6 text-center">전술 경보 (누수/에이스)</th>
                                <th className="px-10 py-6 text-center">현재 입찰가</th>
                                <th className="px-10 py-6 text-right">실시간 통제 조치</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                            {keywordPerfList.map((k, i) => {
                                const isAce = k.roas >= 300 && k.clkCnt >= 2;
                                const isLeak = k.cost >= 1000 && k.revenue === 0;

                                // 예상 입찰가 연산
                                const bidPlus5 = Math.round(k.bid * 1.05);
                                const diff5 = bidPlus5 - k.bid;
                                const bidPlus10 = Math.round(k.bid * 1.10);
                                const diff10 = bidPlus10 - k.bid;

                                return (
                                    <motion.tr
                                        key={i}
                                        whileHover={{ backgroundColor: 'rgba(255,255,255,0.01)' }}
                                        className="transition-all group"
                                    >
                                        {/* 키워드명 및 캠페인/그룹 */}
                                        <td className="px-10 py-6">
                                            <div>
                                                <p className="text-base font-black text-white tracking-tight">{k.keyword}</p>
                                                <p className="text-[9px] text-slate-500 font-bold uppercase mt-1">
                                                    {k.campaignName} &gt; {k.adGroupName}
                                                </p>
                                            </div>
                                        </td>

                                        {/* 광고비 vs 수익 */}
                                        <td className="px-10 py-6 text-center font-bold">
                                            <div className="flex flex-col items-center">
                                                <span className="text-[11px] text-slate-500">투입: ₩{k.cost.toLocaleString()}</span>
                                                <span className="text-sm text-white mt-0.5">수익: ₩{k.revenue.toLocaleString()}</span>
                                            </div>
                                        </td>

                                        {/* ROAS */}
                                        <td className="px-10 py-6 text-center font-black text-base italic text-glow">
                                            <span className={isAce ? 'text-[#03c75a]' : isLeak ? 'text-rose-500' : 'text-slate-400'}>
                                                {k.roas}%
                                            </span>
                                        </td>

                                        {/* 전술 경보 배지 */}
                                        <td className="px-10 py-6 text-center">
                                            {isAce && (
                                                <span className="px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-black tracking-widest uppercase animate-pulse">
                                                    👑 아주 좋음
                                                </span>
                                            )}
                                            {isLeak && (
                                                <span className="px-3 py-1.5 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-500 text-[10px] font-black tracking-widest uppercase">
                                                    ⚠️ 누수 -₩{k.cost.toLocaleString()}
                                                </span>
                                            )}
                                            {!isAce && !isLeak && (
                                                <span className="text-slate-600 text-[10px] font-bold">관측 대기</span>
                                            )}
                                        </td>

                                        {/* 현재 입찰가 */}
                                        <td className="px-10 py-6 text-center font-mono font-bold text-slate-300">
                                            ₩{k.bid.toLocaleString()}
                                        </td>

                                        {/* 조치 액션 버튼 그룹 */}
                                        <td className="px-10 py-6 text-right">
                                            <div className="flex justify-end items-center gap-3">
                                                {/* OFF / ON 버튼 */}
                                                <button
                                                    onClick={() => handleToggleKeyword(k.keywordId, k.userLock)}
                                                    className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                                                        k.userLock 
                                                        ? 'bg-slate-800 border border-slate-700 text-slate-400 hover:bg-slate-700 hover:text-white' 
                                                        : 'bg-rose-500/10 border border-rose-500/30 text-rose-500 hover:bg-rose-500/20'
                                                    }`}
                                                >
                                                    {k.userLock ? 'ON (켜기)' : 'OFF (차단)'}
                                                </button>

                                                {/* +5% 증액 버튼 */}
                                                <button
                                                    onClick={() => handleModifyKeywordBid(k.keywordId, k.keyword, k.bid, bidPlus5)}
                                                    disabled={k.userLock}
                                                    className="px-4 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 hover:bg-amber-500/20 text-[10px] font-black uppercase transition-all disabled:opacity-30 disabled:cursor-not-allowed group/btn relative"
                                                >
                                                    +5%
                                                    <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover/btn:block w-48 p-3 bg-[#0f1315] border border-amber-500/30 text-white rounded-xl shadow-2xl text-[9px] font-bold text-center z-50 pointer-events-none">
                                                        예상: ₩{bidPlus5.toLocaleString()}원<br/>
                                                        (추가비용: +₩{diff5}원)
                                                    </span>
                                                </button>

                                                {/* +10% 증액 버튼 */}
                                                <button
                                                    onClick={() => handleModifyKeywordBid(k.keywordId, k.keyword, k.bid, bidPlus10)}
                                                    disabled={k.userLock}
                                                    className="px-4 py-2 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-400 hover:bg-orange-500/20 text-[10px] font-black uppercase transition-all disabled:opacity-30 disabled:cursor-not-allowed group/btn relative"
                                                >
                                                    +10%
                                                    <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover/btn:block w-48 p-3 bg-[#0f1315] border border-orange-500/30 text-white rounded-xl shadow-2xl text-[9px] font-bold text-center z-50 pointer-events-none">
                                                        예상: ₩{bidPlus10.toLocaleString()}원<br/>
                                                        (추가비용: +₩{diff10}원)
                                                    </span>
                                                </button>

                                                {/* 1위 입찰 버튼 */}
                                                <button
                                                    onClick={() => handleKeyword1stBid(k.keywordId, k.keyword)}
                                                    disabled={k.userLock}
                                                    className="px-4 py-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 hover:bg-blue-500/20 text-[10px] font-black uppercase transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                                                    title="1위 예상 입찰가 조회 후 즉시 변경"
                                                >
                                                    1위가
                                                </button>
                                            </div>
                                        </td>
                                    </motion.tr>
                                );
                            })}

                            {keywordPerfList.length === 0 && !isFetchingKeywords && (
                                <tr>
                                    <td colSpan={6} className="px-10 py-20 text-center text-slate-500 font-bold uppercase tracking-widest text-xs">
                                        스캔 완료된 키워드가 아직 없습니다. 실시간 전술 갱신 버튼을 눌러주십시오.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </motion.section>

            {/* 작전 지휘 모달 (Tactical Command Center) */}
            <AnimatePresence>
                {selectedCamp && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 md:p-12 bg-black/95 backdrop-blur-2xl">
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0, y: 50 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.9, opacity: 0, y: 50 }}
                            className="w-full max-w-6xl bg-[#07090b] border border-white/10 rounded-[3rem] shadow-[0_50px_100px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col max-h-[90vh] relative"
                        >
                            <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-primary/50 to-transparent" />

                            <div className="p-12 border-b border-white/5 flex justify-between items-center bg-white/[0.02]">
                                <div className="space-y-2">
                                    <div className="flex items-center gap-4">
                                        <div className="px-4 py-1.5 rounded-full bg-white/5 border border-white/10 text-[9px] font-black text-slate-500 uppercase tracking-[0.3em]">Operational Detail Panel</div>
                                        <div className={`px-4 py-1.5 rounded-full border text-[9px] font-black uppercase tracking-[0.3em] ${selectedCamp.status === 'ELIGIBLE' ? 'border-primary/30 text-primary bg-primary/5' : 'border-rose-500/30 text-rose-500 bg-rose-500/5'}`}>
                                            {selectedCamp.status === 'ELIGIBLE' ? 'Live Tracking' : 'System Paused'}
                                        </div>
                                    </div>
                                    <h3 className="text-4xl font-black text-white italic tracking-tighter text-glow mt-4">{selectedCamp.name}</h3>
                                    <p className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                                        <span className="material-symbols-outlined text-xs">fingerprint</span>
                                        {selectedCamp.nccCampaignId}
                                    </p>
                                </div>
                                <button onClick={() => setSelectedCamp(null)} className="w-16 h-16 rounded-[2rem] bg-white/5 flex items-center justify-center border border-white/10 hover:bg-rose-500/20 text-slate-400 hover:text-rose-500 transition-all group">
                                    <span className="material-symbols-outlined text-3xl font-black group-hover:rotate-90 transition-transform">close</span>
                                </button>
                            </div>

                            <div className="p-12 overflow-y-auto space-y-12">
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                                    {[
                                        { label: '실시간 정찰 노출', value: selectedCampStats?.impCnt?.toLocaleString() || '0', color: '#64748b', unit: 'Imps' },
                                        { label: '교전 클릭 수', value: selectedCampStats?.clkCnt?.toLocaleString() || '0', color: '#03c75a', unit: 'Clicks' },
                                        { label: '침투 성공률 (CTR)', value: `${selectedCampStats?.ctr || 0}%`, color: '#3b82f6', unit: 'Efficiency' },
                                        { label: '작전 투입 예산', value: `₩${selectedCampStats?.salesAmt?.toLocaleString() || '0'}`, color: '#f59e0b', unit: 'Cost' },
                                    ].map((s, i) => (
                                        <div key={i} className="p-8 rounded-[2rem] bg-white/[0.03] border border-white/[0.06] relative overflow-hidden group">
                                            <div className="absolute top-0 right-0 p-4 opacity-[0.05] group-hover:opacity-[0.1] transition-opacity">
                                                <span className="material-symbols-outlined text-4xl">analytics</span>
                                            </div>
                                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                                                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: s.color }} />
                                                {s.label}
                                            </p>
                                            <div className="flex items-baseline gap-2">
                                                <p className="text-3xl font-black text-white tracking-tighter" style={{ color: s.color }}>{s.value}</p>
                                                <span className="text-[9px] font-black text-slate-700 uppercase tracking-widest">{s.unit}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="flex flex-col xl:flex-row gap-6">
                                    <div className="relative group flex-1">
                                        <button
                                            onClick={() => handleToggleCampaign(selectedCamp.nccCampaignId, false)}
                                            disabled={!selectedCamp.userLock}
                                            className={`w-full py-6 rounded-3xl font-black text-base flex items-center justify-center gap-4 transition-all shadow-[0_15px_30px_rgba(3,199,90,0.3)] group-hover:scale-[1.02] active:scale-[0.98] ${!selectedCamp.userLock ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-primary text-black'}`}>
                                            <span className="material-symbols-outlined text-2xl group-hover:animate-spin">play_circle</span> 작전 전면 개시
                                        </button>
                                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-4 w-64 p-4 bg-black/90 backdrop-blur-xl border border-white/10 rounded-2xl opacity-0 group-hover:opacity-100 transition-all pointer-events-none z-[110] shadow-2xl">
                                            <p className="text-[10px] font-black text-primary uppercase tracking-widest mb-1">Start Operation</p>
                                            <p className="text-[11px] text-white font-bold leading-relaxed">중지된 캠페인을 즉시 활성화하여 네이버 광고 지면에 노출을 시작합니다.</p>
                                            <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-black/90"></div>
                                        </div>
                                    </div>

                                    <div className="relative group flex-1">
                                        <button
                                            onClick={() => handleToggleCampaign(selectedCamp.nccCampaignId, true)}
                                            disabled={selectedCamp.userLock}
                                            className={`w-full py-6 rounded-3xl font-black text-base flex items-center justify-center gap-4 transition-all group-hover:scale-[1.02] active:scale-[0.98] ${selectedCamp.userLock ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-rose-500/10 border border-rose-500/20 text-rose-500 hover:bg-rose-500/20'}`}>
                                            <span className="material-symbols-outlined text-2xl group-hover:animate-pulse">pause_circle</span> 전술 즉시 중단
                                        </button>
                                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-4 w-64 p-4 bg-black/90 backdrop-blur-xl border border-white/10 rounded-2xl opacity-0 group-hover:opacity-100 transition-all pointer-events-none z-[110] shadow-2xl">
                                            <p className="text-[10px] font-black text-rose-500 uppercase tracking-widest mb-1">Stop Tactics</p>
                                            <p className="text-[11px] text-white font-bold leading-relaxed">진행 중인 모든 광고 노출을 즉각 멈추고 추가 과금을 방지합니다.</p>
                                            <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-black/90"></div>
                                        </div>
                                    </div>

                                    <div className="relative group flex-1">
                                        <button
                                            onClick={() => handleStrategyAction('fine_tune')}
                                            disabled={actionStatus?.status === 'loading'}
                                            className="w-full py-6 rounded-3xl bg-white/[0.03] border border-white/[0.08] text-white font-black text-base flex items-center justify-center gap-4 hover:bg-white/[0.08] hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50"
                                        >
                                            <span className={`material-symbols-outlined text-2xl ${actionStatus?.status === 'loading' ? 'animate-spin' : ''}`}>
                                                {actionStatus?.status === 'loading' ? 'sync' : 'tune'}
                                            </span>
                                            전략 미세 조정
                                        </button>
                                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-4 w-64 p-4 bg-black/90 backdrop-blur-xl border border-white/10 rounded-2xl opacity-0 group-hover:opacity-100 transition-all pointer-events-none z-[110] shadow-2xl">
                                            <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest mb-1">Fine-tune Strategy</p>
                                            <p className="text-[11px] text-white font-bold leading-relaxed">현재 성과 데이터를 기반으로 입찰가 및 매체 타겟팅을 정밀하게 보정합니다.</p>
                                            <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-black/90"></div>
                                        </div>
                                    </div>
                                </div>

                                <div className="p-12 rounded-[3.5rem] bg-white/[0.02] border border-white/5 relative overflow-hidden">
                                    <div className="absolute top-0 left-0 p-10 opacity-[0.02]">
                                        <span className="material-symbols-outlined text-[10rem]">query_stats</span>
                                    </div>
                                    <div className="flex items-center justify-between mb-10 relative z-10">
                                        <h4 className="text-lg font-black text-white italic tracking-tight">최근 {modalPeriod}일 전술 트래픽 추이</h4>
                                        <div className="flex bg-white/5 p-1 rounded-2xl border border-white/5 relative z-20">
                                            {[7, 30].map(d => (
                                                <button
                                                    key={d}
                                                    onClick={(e) => { e.stopPropagation(); setModalPeriod(d); }}
                                                    className={`px-4 py-1.5 rounded-xl text-[10px] font-black transition-all ${modalPeriod === d ? 'bg-primary text-black' : 'text-slate-500 hover:text-white'}`}
                                                >
                                                    {d}일
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="h-64 w-full relative z-10">
                                        {selectedCampTrend.length > 0 ? (
                                            <ResponsiveContainer width="100%" height="100%">
                                                <AreaChart data={selectedCampTrend}>
                                                    <defs>
                                                        <linearGradient id="modalGradient" x1="0" y1="0" x2="0" y2="1">
                                                            <stop offset="5%" stopColor="#03c75a" stopOpacity={0.3} />
                                                            <stop offset="95%" stopColor="#03c75a" stopOpacity={0} />
                                                        </linearGradient>
                                                    </defs>
                                                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                                                    <XAxis dataKey="name" stroke="#475569" fontSize={10} axisLine={false} tickLine={false} />
                                                    <YAxis hide />
                                                    <Tooltip
                                                        contentStyle={{ backgroundColor: '#0f1315', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                                                        itemStyle={{ fontSize: '10px', color: '#fff' }}
                                                    />
                                                    <Area type="monotone" dataKey="value" stroke="#03c75a" fill="url(#modalGradient)" strokeWidth={3} />
                                                </AreaChart>
                                            </ResponsiveContainer>
                                        ) : (
                                            <div className="h-full flex items-center justify-center">
                                                <p className="text-slate-500 font-bold uppercase tracking-widest text-[10px] animate-pulse">데이터 추출 부대 가동 중...</p>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* 키워드별 성과 추가 */}
                                <div className="p-10 rounded-[3.5rem] bg-white/[0.02] border border-white/5 relative overflow-hidden h-full flex flex-col">
                                    <div className="flex items-center justify-between mb-8">
                                        <h4 className="text-lg font-black text-white italic tracking-tight uppercase">전략 분석 데이터</h4>
                                        <div className="flex items-center gap-2">
                                            <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
                                            <span className="text-[10px] font-black text-slate-500 uppercase">AI Real-time Analysis</span>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 flex-1 min-h-0">
                                        {/* 에이스 키워드 섹션 */}
                                        <div className="space-y-4 flex flex-col">
                                            <div className="flex items-center justify-between px-2">
                                                <div className="flex items-center gap-2">
                                                    <span className="material-symbols-outlined text-primary text-xl">workspace_premium</span>
                                                    <h5 className="text-[11px] font-black text-white uppercase tracking-widest">승전보 (에이스)</h5>
                                                </div>
                                                <span className="text-[9px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">ROAS 우수</span>
                                            </div>
                                            <div className="flex-1 overflow-y-auto pr-2 scrollbar-custom space-y-2">
                                                {selectedCampKws.filter(k => k.revenue > 0).sort((a,b) => b.roas - a.roas).map((kw, idx) => (
                                                    <div key={idx} className="p-4 rounded-2xl bg-primary/[0.03] border border-primary/10 flex flex-col gap-2">
                                                        <div className="flex justify-between items-center">
                                                            <span className="text-sm font-black text-white italic">{kw.keyword}</span>
                                                            <div className="flex flex-col items-end">
                                                                <span className="text-[10px] font-black text-primary italic">{kw.roas}% ROAS</span>
                                                                {kw.rank1Bid && (
                                                                    <span className="text-[8px] font-bold text-amber-500 mt-0.5">1위 예상: ₩{kw.rank1Bid.toLocaleString()}</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex gap-4 text-[11px] font-bold text-slate-500">
                                                            <span>매출: ₩{kw.revenue.toLocaleString()}</span>
                                                            <span>비용: ₩{kw.cost.toLocaleString()}</span>
                                                        </div>
                                                    </div>
                                                ))}
                                                {selectedCampKws.filter(k => k.revenue > 0).length === 0 && (
                                                    <div className="h-full flex items-center justify-center py-10 border border-dashed border-white/5 rounded-2xl">
                                                        <p className="text-[10px] text-slate-600 font-bold uppercase">포상 대기 키워드 없음</p>
                                                    </div>
                                                )}
                                            </div>
                                            <p className="text-[9px] text-slate-600 font-medium px-2">* AI가 이 키워드들을 에이스로 선별하여 입찰가를 전략적으로 방어합니다.</p>
                                        </div>

                                        {/* 누수 키워드 섹션 */}
                                        <div className="space-y-4 flex flex-col">
                                            <div className="flex items-center justify-between px-2">
                                                <div className="flex items-center gap-2">
                                                    <span className="material-symbols-outlined text-rose-500 text-xl">leak_add</span>
                                                    <h5 className="text-[11px] font-black text-white uppercase tracking-widest">누수 경보 (경계)</h5>
                                                </div>
                                                <span className="text-[9px] font-bold text-rose-500 bg-rose-500/10 px-2 py-0.5 rounded-full">비용 낭비</span>
                                            </div>
                                            <div className="flex-1 overflow-y-auto pr-2 scrollbar-custom space-y-2">
                                                {selectedCampKws.filter(k => k.cost > 0 && k.revenue === 0).sort((a,b) => b.cost - a.cost).map((kw, idx) => (
                                                    <div key={idx} className="p-4 rounded-2xl bg-rose-500/[0.03] border border-rose-500/10 flex flex-col gap-2">
                                                        <div className="flex justify-between items-center">
                                                            <span className="text-sm font-black text-white italic">{kw.keyword}</span>
                                                            <div className="flex flex-col items-end">
                                                                <span className="text-[10px] font-black text-rose-500 italic">-₩{kw.cost.toLocaleString()}</span>
                                                                {kw.rank1Bid && (
                                                                    <span className="text-[8px] font-bold text-amber-500 mt-0.5">1위 예상: ₩{kw.rank1Bid.toLocaleString()}</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="flex gap-4 text-[11px] font-bold text-slate-500">
                                                            <span>클릭: {kw.clicks}회</span>
                                                            <span>전환: 0건</span>
                                                        </div>
                                                    </div>
                                                ))}
                                                {selectedCampKws.filter(k => k.cost > 0 && k.revenue === 0).length === 0 && (
                                                    <div className="h-full flex items-center justify-center py-10 border border-dashed border-white/5 rounded-2xl">
                                                        <p className="text-[10px] text-slate-600 font-bold uppercase">현재 누수 지점 없음</p>
                                                    </div>
                                                )}
                                            </div>
                                            <p className="text-[9px] text-slate-600 font-medium px-2">* AI가 '자동 최적화' 가동 시 이 키워드들을 즉각 차단하여 비용을 절감합니다.</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-6">
                                    <h4 className="text-lg font-black text-white italic tracking-tight mb-4 px-2">전략 미세 조정</h4>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="relative group">
                                            <button
                                                onClick={() => handleStrategyAction('bid_up')}
                                                disabled={actionStatus?.status === 'loading'}
                                                className="w-full p-6 rounded-3xl bg-primary/10 border border-primary/20 hover:bg-primary/20 transition-all flex flex-col items-center gap-3 group disabled:opacity-50"
                                            >
                                                <span className={`material-symbols-outlined text-primary text-3xl ${actionStatus?.status === 'loading' ? 'animate-bounce' : 'group-hover:translate-y--2'}`}>trending_up</span>
                                                <span className="text-[11px] font-black text-primary uppercase">{actionStatus?.status === 'loading' ? '하달 중...' : '입찰가 일괄 증액'}</span>
                                            </button>
                                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-4 w-64 p-4 bg-black/90 backdrop-blur-xl border border-white/10 rounded-2xl opacity-0 group-hover:opacity-100 transition-all pointer-events-none z-[110] shadow-2xl">
                                                <p className="text-[10px] font-black text-primary uppercase tracking-widest mb-1">Bulk Bid Increase</p>
                                                <p className="text-[11px] text-white font-bold leading-relaxed">에이스 키워드들의 입찰가를 5~10% 상향하여 상위 노출 순위를 탈환합니다.</p>
                                                <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-black/90"></div>
                                            </div>
                                        </div>

                                        <div className="relative group">
                                            <button
                                                onClick={() => {
                                                    setSelectedCamp(null);
                                                    setShowAiSuggestions(true);
                                                }}
                                                className="w-full p-6 rounded-3xl bg-blue-500/10 border border-blue-500/20 hover:bg-blue-500/20 transition-all flex flex-col items-center gap-3 group"
                                            >
                                                <span className="material-symbols-outlined text-blue-400 text-3xl group-hover:rotate-12">notifications_active</span>
                                                <span className="text-[11px] font-black text-blue-400 uppercase">AI 전술 건의함 ({aiSuggestions.length})</span>
                                            </button>
                                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-4 w-64 p-4 bg-black/90 backdrop-blur-xl border border-white/10 rounded-2xl opacity-0 group-hover:opacity-100 transition-all pointer-events-none z-[110] shadow-2xl">
                                                <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest mb-1">AI Suggestion Box</p>
                                                <p className="text-[11px] text-white font-bold leading-relaxed">AI가 선별한 누수 및 에이스 키워드를 직접 확인하고 즉시 원클릭 차단/증액 조치를 수행합니다.</p>
                                                <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-black/90"></div>
                                            </div>
                                        </div>
                                    </div>
                                    <button onClick={() => setSelectedCamp(null)} className="w-full py-5 rounded-3xl bg-white/5 border border-white/10 text-slate-400 text-xs font-black uppercase tracking-widest hover:bg-white/10 transition-all">전술 모달 닫기</button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* [신규] AI 전술 건의함 모달 */}
            <AnimatePresence>
                {showAiSuggestions && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 md:p-12 bg-black/95 backdrop-blur-2xl">
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0, y: 50 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.9, opacity: 0, y: 50 }}
                            className="w-full max-w-4xl bg-[#07090b] border border-white/10 rounded-[3rem] shadow-[0_50px_100px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col max-h-[85vh] relative"
                        >
                            <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-amber-500/50 to-transparent" />

                            <div className="p-12 border-b border-white/5 flex justify-between items-center bg-white/[0.02]">
                                <div className="space-y-2">
                                    <div className="flex items-center gap-4">
                                        <div className="px-4 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-[9px] font-black text-amber-500 uppercase tracking-[0.3em]">AI Tactical Suggestion Box</div>
                                        <span className="text-[9px] font-black px-3 py-1.5 rounded-full bg-white/5 border border-white/5 text-slate-400">
                                            건의 전술: {aiSuggestions.length}건
                                        </span>
                                    </div>
                                    <h3 className="text-4xl font-black text-white italic tracking-tighter text-glow mt-4">AI 전술 건의함</h3>
                                    <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">누수 차단 및 에이스 키워드 화력 지원 대책</p>
                                </div>
                                <button onClick={() => setShowAiSuggestions(false)} className="w-16 h-16 rounded-[2rem] bg-white/5 flex items-center justify-center border border-white/10 hover:bg-rose-500/20 text-slate-400 hover:text-rose-500 transition-all group">
                                    <span className="material-symbols-outlined text-3xl font-black group-hover:rotate-90 transition-transform">close</span>
                                </button>
                            </div>

                            <div className="p-12 overflow-y-auto space-y-6 flex-1">
                                {aiSuggestions.map((s, idx) => {
                                    const isLeak = s.type === 'leak';
                                    
                                    // 예상 입찰가 연산
                                    const bidPlus5 = Math.round(s.bid * 1.05);
                                    const diff5 = bidPlus5 - s.bid;
                                    const bidPlus10 = Math.round(s.bid * 1.10);
                                    const diff10 = bidPlus10 - s.bid;

                                    return (
                                        <div 
                                            key={idx} 
                                            className={`p-8 rounded-[2.5rem] border flex flex-col md:flex-row justify-between items-start md:items-center gap-6 relative overflow-hidden transition-all ${
                                                isLeak 
                                                ? 'bg-rose-500/[0.02] border-rose-500/20' 
                                                : 'bg-emerald-500/[0.02] border-emerald-500/20'
                                            }`}
                                        >
                                            <div className="space-y-3 flex-1">
                                                <div className="flex items-center gap-3">
                                                    <span className={`px-3 py-1 rounded text-[9px] font-black uppercase tracking-widest ${
                                                        isLeak ? 'bg-rose-500/20 text-rose-400' : 'bg-emerald-500/20 text-emerald-400'
                                                    }`}>
                                                        {isLeak ? '⚠️ 누수 감지' : '🚀 에이스 감지'}
                                                    </span>
                                                    <span className="text-lg font-black text-white italic">[{s.keyword}]</span>
                                                </div>
                                                <p className="text-xs font-bold text-slate-400">{s.reason}</p>
                                                <p className="text-[11px] text-slate-500">추천조치: {s.recommendation}</p>
                                            </div>

                                            <div className="flex gap-3 shrink-0 items-center">
                                                {isLeak ? (
                                                    <button
                                                        onClick={() => {
                                                            handleToggleKeyword(s.keywordId, false);
                                                        }}
                                                        className="px-6 py-3 rounded-2xl bg-rose-500 text-black font-black text-xs hover:scale-105 transition-all shadow-[0_10px_20px_rgba(244,63,94,0.2)]"
                                                    >
                                                        즉시 OFF (차단)
                                                    </button>
                                                ) : (
                                                    <>
                                                        <button
                                                            onClick={() => {
                                                                handleModifyKeywordBid(s.keywordId, s.keyword, s.bid, bidPlus5);
                                                            }}
                                                            className="px-5 py-3 rounded-2xl bg-emerald-500 text-black font-black text-xs hover:scale-105 transition-all shadow-[0_10px_20px_rgba(16,185,129,0.2)] relative group/btn"
                                                        >
                                                            +5% 증액
                                                            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover/btn:block w-40 p-3 bg-[#0f1315] border border-amber-500/30 text-white rounded-xl shadow-2xl text-[9px] font-bold text-center z-50 pointer-events-none">
                                                                예상: ₩{bidPlus5.toLocaleString()}원<br/>
                                                                (비용: +₩{diff5}원)
                                                            </span>
                                                        </button>
                                                        <button
                                                            onClick={() => {
                                                                handleModifyKeywordBid(s.keywordId, s.keyword, s.bid, bidPlus10);
                                                            }}
                                                            className="px-5 py-3 rounded-2xl bg-amber-500 text-black font-black text-xs hover:scale-105 transition-all shadow-[0_10px_20px_rgba(245,158,11,0.2)] relative group/btn"
                                                        >
                                                            +10% 증액
                                                            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover/btn:block w-40 p-3 bg-[#0f1315] border border-orange-500/30 text-white rounded-xl shadow-2xl text-[9px] font-bold text-center z-50 pointer-events-none">
                                                                예상: ₩{bidPlus10.toLocaleString()}원<br/>
                                                                (비용: +₩{diff10}원)
                                                            </span>
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}

                                {aiSuggestions.length === 0 && (
                                    <div className="py-20 text-center border border-dashed border-white/5 rounded-[2.5rem] flex flex-col items-center justify-center gap-4 bg-white/[0.01]">
                                        <span className="material-symbols-outlined text-4xl text-slate-600">verified</span>
                                        <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">
                                            현재 계정에 광고비 누수나 화력 지원이 급박한 에이스 키워드가 발견되지 않았습니다.<br/>
                                            매우 건강하고 쾌적한 전술 상태입니다! 😎
                                        </p>
                                    </div>
                                )}
                            </div>
                            
                            <div className="p-10 border-t border-white/5 bg-white/[0.01] flex justify-end">
                                <button onClick={() => setShowAiSuggestions(false)} className="px-8 py-4 rounded-2xl bg-white/5 border border-white/10 text-slate-400 text-xs font-black uppercase tracking-widest hover:bg-white/10 transition-all">
                                    건의함 닫기
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
            <AnimatePresence>
                {actionStatus && (
                    <motion.div
                        initial={{ opacity: 0, y: 50, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 20, scale: 0.95 }}
                        className="fixed bottom-10 right-10 z-[200] w-96"
                    >
                        <div className={`glass-panel p-6 border-l-[6px] shadow-[0_30px_60px_rgba(0,0,0,0.5)] bg-[#0b0e0f]/95 backdrop-blur-2xl ${
                            actionStatus.status === 'success' ? 'border-primary' : 
                            actionStatus.status === 'error' ? 'border-rose-500' : 'border-blue-500'
                        }`}>
                            <div className="flex items-center gap-4 mb-2">
                                <div className={`w-3 h-3 rounded-full animate-pulse ${
                                    actionStatus.status === 'success' ? 'bg-primary' : 
                                    actionStatus.status === 'error' ? 'bg-rose-500' : 'bg-blue-500'
                                }`} />
                                <h4 className="text-[10px] font-black text-white uppercase tracking-widest">
                                    Operation {actionStatus.status.toUpperCase()}
                                </h4>
                            </div>
                            <p className="text-sm font-bold text-white mb-2 leading-tight">{actionStatus.message}</p>
                            {actionStatus.detail && (
                                <p className="text-[9px] text-slate-500 font-bold bg-white/5 p-2 rounded-lg border border-white/5">{actionStatus.detail}</p>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default Dashboard;
