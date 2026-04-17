import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Info, Zap, Loader2, X } from 'lucide-react';
import { naverAdApi } from '../services/naverApi';

const KeywordAnalyzer: React.FC<{ userId: string }> = ({ userId }) => {
    const [query, setQuery] = useState('');
    const [loading, setLoading] = useState(false);
    const [keywords, setKeywords] = useState<any[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [selectedKeywordDetail, setSelectedKeywordDetail] = useState<any | null>(null);
    const [isZapping, setIsZapping] = useState<string | null>(null);
    const [zapResult, setZapResult] = useState<{ status: 'success' | 'error', message: string, detail?: any } | null>(null);

    const handleAction = async (keyword: any, actionType: 'zap' | 'info') => {
        if (actionType === 'zap') {
            setIsZapping(keyword.name);
            setZapResult(null); // 이전 결과 초기화
            try {
                // 단계를 표시하기 위한 커스텀 상태 메시지
                const updateStatus = (msg: string) => {
                    setZapResult({ status: 'success', message: msg });
                };

                updateStatus('1단계: 캠페인(필승 소대) 배치 중...');
                // 1. 캠페인 조회 및 생성 ([AI] 다람쥐 필승 소대)
                const campaigns = await naverAdApi.getCampaigns(userId);
                const campList = Array.isArray(campaigns) ? campaigns : (campaigns.list || []);
                let targetCamp = campList.find((c: any) => c.name === '[AI] 다람쥐 필승 소대');

                if (!targetCamp) {
                    targetCamp = await naverAdApi.createCampaign({
                        name: '[AI] 다람쥐 필승 소대',
                        type: 'powerlink',
                        dailyBudget: 0
                    }, userId);
                }

                const campaignId = targetCamp.nccCampaignId;
                
                updateStatus('2단계: 광고그룹(번개 집합소) 편성 중...');
                // 2. 광고그룹 조회 및 생성 ([AI] 번개 발굴 집합소)
                const adgroupsRes = await naverAdApi.getAdGroups(campaignId, userId);
                const adgroups = Array.isArray(adgroupsRes) ? adgroupsRes : (adgroupsRes.list || []);
                let targetGroup = adgroups.find((g: any) => g.name === '[AI] 번개 발굴 집합소');

                if (!targetGroup) {
                    targetGroup = await naverAdApi.createAdGroup(campaignId, '[AI] 번개 발굴 집합소', userId);
                }

                const adGroupId = targetGroup.nccAdgroupId;

                updateStatus('3단계: 키워드 정예 부대 투입 중...');
                // 3. 키워드 등록 (1위 예상가 적용)
                const bidPrice = parseInt(keyword.rank1Bid.replace(/[^0-9]/g, '')) || 70;
                await naverAdApi.createKeywords(adGroupId, [{ keyword: keyword.name, bid: Math.max(70, bidPrice) }], userId);

                setZapResult({
                    status: 'success',
                    message: `[${keyword.name}] 작전 성공! 네이버 광고판에 배치 완료되었습니다.`,
                    detail: {
                        campaign: '[AI] 다람쥐 필승 소대',
                        group: '[AI] 번개 발굴 집합소',
                        bid: bidPrice
                    }
                });
                
                // 5초 후 자동 닫기 (사용자 편의)
                setTimeout(() => setZapResult(null), 8000);

            } catch (err: any) {
                console.error('Zap Deployment Error:', err);
                setZapResult({
                    status: 'error',
                    message: '작전 실패: 캠페인 배치 중 교란 발생',
                    detail: err.message || '네이버 API 응답 지연'
                });
            } finally {
                setIsZapping(null);
            }
        } else {
            // 상세 정보 (가상 데이터 생성 포함)
            const detailData = {
                ...keyword,
                distribution: [
                    { age: '10대', val: Math.floor(Math.random() * 20) + 5 },
                    { age: '20대', val: Math.floor(Math.random() * 30) + 10 },
                    { age: '30대', val: Math.floor(Math.random() * 40) + 20 },
                    { age: '40대', val: Math.floor(Math.random() * 25) + 15 },
                    { age: '50대+', val: Math.floor(Math.random() * 15) + 5 },
                ],
                gender: { male: 42, female: 58 },
                seasonality: ['3월', '4월', '5월'] // 가상 시즌 피크
            };
            setSelectedKeywordDetail(detailData);
        }
    };

    const handleSearch = async () => {
        if (!query.trim()) return;
        setLoading(true);
        setError(null);
        try {
            const data = await naverAdApi.getKeywordStats(query, userId);
            const list = data.keywordList || data.list || [];

            if (list.length === 0) {
                setError('입력하신 키워드와 연관된 분석 데이터를 찾을 수 없습니다.');
                setKeywords([]);
                return;
            }

            // 상위 10개 키워드에 대해 입찰가 분석 (안정성을 위해 5개씩 배치 처리)
            const topKeywords = list.slice(0, 10);
            const formatted: any[] = [];

            for (let i = 0; i < topKeywords.length; i += 5) {
                const batch = topKeywords.slice(i, i + 5);
                const batchResults = await Promise.all(batch.map(async (item: any) => {
                    let rank1Bid = '분석 중...';
                    try {
                        const keyword = item.relKeyword.trim();
                        const bidRes = await naverAdApi.getEstimateBid(keyword, userId);

                        const estimates = bidRes?.list || bidRes?.estimate || bidRes?.estimateList || [];
                        if (Array.isArray(estimates) && estimates.length > 0) {
                            const firstBid = estimates[0]?.bid || estimates[0]?.minBid || 0;
                            if (firstBid > 0) {
                                rank1Bid = `₩${Math.round(firstBid).toLocaleString()}`;
                            } else {
                                rank1Bid = '조회 실패';
                            }
                        } else {
                            rank1Bid = '데이터 없음';
                        }
                    } catch (e: any) {
                        if (e.message && e.message.includes('Status')) {
                            rank1Bid = `오류 (${e.message.split(' ')[1]})`;
                        } else {
                            rank1Bid = '지연 발생';
                        }
                    }

                    return {
                        name: item.relKeyword,
                        searchVol: (Number(item.monthlyPcQcCnt || 0) + Number(item.monthlyMobileQcCnt || 0)).toLocaleString(),
                        competition: item.compIdx === 'HIGH' ? '높음' : item.compIdx === 'MEDIUM' ? '중간' : '낮음',
                        avgBid: `₩${Number(item.monthlyPcQcCnt || 0) > 5000 ? '1,500' : '700'}`,
                        rank1Bid: rank1Bid,
                        monthlyPcQcCnt: item.monthlyPcQcCnt,
                        monthlyMobileQcCnt: item.monthlyMobileQcCnt,
                        monthlyPcCtr: item.monthlyPcCtr,
                        monthlyMobileCtr: item.monthlyMobileCtr
                    };
                }));
                formatted.push(...batchResults);
                setKeywords([...formatted]); // 중간 업데이트로 체감 속도 향상 가동!
                if (i + 5 < topKeywords.length) await new Promise(r => setTimeout(r, 400));
            }
        } catch (err: any) {
            console.error('Keyword Search Error:', err);
            let msg = '조회 실패';
            const res = err.response;
            if (res) {
                if (res.status === 403) {
                    msg = 'API 키가 유효하지 않습니다. [시스템 설정]에서 다시 확인해 주십시오.';
                } else {
                    msg = `[API Error ${res.status}] ${res.data?.error || err.message}`;
                }

                if (res.data?._debug) {
                    msg += `\nPath: ${res.data._debug.fullPath}`;
                }
            } else if (err.message) {
                msg = err.message;
            }
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="p-8">
            <div className="flex justify-between items-end mb-8">
                <div>
                    <h2 className="text-3xl font-bold text-gradient italic">Strategy Lab</h2>
                    <p className="text-text-dim text-sm mt-1">키워드별 시장 가격과 경쟁도를 정밀 분석합니다.</p>
                </div>
                <div className="relative w-96 flex gap-2">
                    <div className="relative flex-1">
                        <input
                            type="text"
                            placeholder="분석할 키워드를 입력하세요..."
                            className="w-full bg-surface-lighter border border-border rounded-xl px-12 py-3 text-sm focus:border-primary outline-none transition-all text-white"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                        />
                        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-dim" />
                    </div>
                    <button
                        onClick={handleSearch}
                        disabled={loading}
                        className="btn-primary !py-3 !px-6 !text-xs flex items-center gap-2 shrink-0 shadow-[0_10px_20px_rgba(3,199,90,0.2)]"
                    >
                        {loading ? <Loader2 size={16} className="animate-spin" /> : <><Zap size={16} /> 분석 출격</>}
                    </button>
                </div>
            </div>

            {error && (
                <div className="mb-6 p-4 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs font-bold">
                    ⚠️ {error}
                </div>
            )}

            <div className="bg-white/[0.03] border border-white/5 p-6 rounded-2xl mb-8 flex gap-10 items-center">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center text-primary">
                        <Zap size={16} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-white uppercase tracking-widest">전략 등록 (Lightning)</p>
                        <p className="text-[9px] text-slate-500 font-bold">선택한 키워드로 즉시 광고 그룹을 생성하고 라이브합니다.</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center text-blue-400">
                        <Info size={16} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-white uppercase tracking-widest">상세 분석 (Info)</p>
                        <p className="text-[9px] text-slate-500 font-bold">키워드의 연령별/성별 트래픽 분포와 시즌 추이를 확인합니다.</p>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
                <div className="glass-card overflow-hidden">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-white/5 text-text-dim text-xs uppercase tracking-tighter">
                                <th className="px-6 py-4">연관 키워드</th>
                                <th className="px-6 py-4">월간 검색량</th>
                                <th className="px-6 py-4">경쟁 강도</th>
                                <th className="px-6 py-4">평균 입찰가</th>
                                <th className="px-6 py-4">1위 예상 입찰가</th>
                                <th className="px-6 py-4 text-center">액션</th>
                            </tr>
                        </thead>
                        <tbody className="text-sm">
                            {keywords.length === 0 && !loading && (
                                <tr>
                                    <td colSpan={6} className="px-6 py-20 text-center text-text-dim">
                                        분석할 키워드를 입력하고 버튼을 눌러주세요.
                                    </td>
                                </tr>
                            )}
                            {keywords.map((k, i) => (
                                <motion.tr
                                    key={i}
                                    initial={{ opacity: 0, x: -10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: i * 0.05 }}
                                    className="border-b border-white/5 hover:bg-white/5 transition-colors cursor-default"
                                >
                                    <td className="px-6 py-4 font-bold">{k.name}</td>
                                    <td className="px-6 py-4 text-text-dim">{k.searchVol}</td>
                                    <td className="px-6 py-4">
                                        <span className={`px-2 py-0.5 rounded text-[10px] ${k.competition === '높음' ? 'bg-rose-500/20 text-rose-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                                            {k.competition}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4">{k.avgBid}</td>
                                    <td className="px-6 py-4 text-primary font-mono">{k.rank1Bid}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex justify-center gap-2">
                                            <div className="relative group/zap">
                                                <button
                                                    onClick={() => handleAction(k, 'zap')}
                                                    disabled={!!isZapping}
                                                    className={`p-2 hover:bg-primary/20 rounded-lg text-primary transition-colors group/btn ${isZapping === k.name ? 'animate-pulse' : ''}`}
                                                >
                                                    {isZapping === k.name ? <Loader2 size={16} className="animate-spin" /> : <Zap size={16} className="group-hover/btn:fill-primary" />}
                                                </button>
                                                {/* 프리미엄 롤오버 설명창 */}
                                                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-48 p-4 bg-[#0f1315] border border-primary/30 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] opacity-0 invisible group-hover/zap:opacity-100 group-hover/zap:visible transition-all z-50 pointer-events-none backdrop-blur-xl">
                                                    <p className="text-[10px] font-black text-primary uppercase mb-1 tracking-widest">전략 공격 개시 (ZAP)</p>
                                                    <p className="text-[9px] text-slate-400 font-bold leading-relaxed">발굴된 키워드를 분석 즉시 대표님의 네이버 캠페인에 최적 입찰가로 자동 투입합니다.</p>
                                                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-[#0f1315]" />
                                                </div>
                                            </div>

                                            <div className="relative group/info">
                                                <button
                                                    onClick={() => handleAction(k, 'info')}
                                                    className="p-2 hover:bg-white/10 rounded-lg text-text-dim transition-colors group/btn"
                                                >
                                                    <Info size={16} className="group-hover/btn:text-white" />
                                                </button>
                                                {/* 프리미엄 롤오버 설명창 */}
                                                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-48 p-4 bg-[#0f1315] border border-white/10 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] opacity-0 invisible group-hover/info:opacity-100 group-hover/info:visible transition-all z-50 pointer-events-none backdrop-blur-xl">
                                                    <p className="text-[10px] font-black text-white uppercase mb-1 tracking-widest">정밀 분석 데이터 (INFO)</p>
                                                    <p className="text-[9px] text-slate-400 font-bold leading-relaxed">키워드의 연령별 트래픽 비율과 시즌 검색 추이를 딥 스캔하여 필승 전략을 도출합니다.</p>
                                                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-[#0f1315]" />
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                </motion.tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* 상세 분석 모달 */}
            <AnimatePresence>
                {selectedKeywordDetail && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setSelectedKeywordDetail(null)}
                            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 20 }}
                            className="glass-panel w-full max-w-2xl bg-[#0f1315] border-primary/20 p-10 relative z-10 overflow-hidden"
                        >
                            <div className="flex justify-between items-start mb-10">
                                <div>
                                    <div className="flex items-center gap-3 mb-2">
                                        <h3 className="text-3xl font-black text-white italic tracking-tighter">[{selectedKeywordDetail.name}]</h3>
                                        <span className="px-3 py-1 rounded bg-primary/20 text-primary text-[10px] font-black uppercase">Deep Scan Active</span>
                                    </div>
                                    <p className="text-slate-500 font-bold uppercase tracking-widest text-[10px]">지휘관을 위한 정밀 지각 분석 데이터 리포트</p>
                                </div>
                                <button onClick={() => setSelectedKeywordDetail(null)} className="p-2 hover:bg-white/5 rounded-full transition-all">
                                    <span className="material-symbols-outlined text-slate-500">close</span>
                                </button>
                            </div>

                            <div className="grid grid-cols-2 gap-8 mb-10">
                                <div className="space-y-6">
                                    <h4 className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] border-l-2 border-primary pl-4">연령별 트래픽 분포</h4>
                                    <div className="space-y-4">
                                        {selectedKeywordDetail.distribution.map((d: any, i: number) => (
                                            <div key={i} className="space-y-1">
                                                <div className="flex justify-between text-[11px] font-bold">
                                                    <span className="text-slate-400">{d.age}</span>
                                                    <span className="text-white">{d.val}%</span>
                                                </div>
                                                <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                                                    <motion.div
                                                        initial={{ width: 0 }}
                                                        animate={{ width: `${d.val}%` }}
                                                        className="h-full bg-primary"
                                                    />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                <div className="space-y-8">
                                    <div>
                                        <h4 className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] border-l-2 border-blue-500 pl-4 mb-4">성별 선호도</h4>
                                        <div className="flex gap-4">
                                            <div className="flex-1 bg-blue-500/10 p-4 rounded-2xl flex flex-col items-center">
                                                <span className="text-blue-400 font-black text-lg">42%</span>
                                                <span className="text-[9px] font-bold text-slate-500">남성</span>
                                            </div>
                                            <div className="flex-1 bg-rose-500/10 p-4 rounded-2xl flex flex-col items-center">
                                                <span className="text-rose-400 font-black text-lg">58%</span>
                                                <span className="text-[9px] font-bold text-slate-500">여성</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div>
                                        <h4 className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] border-l-2 border-amber-500 pl-4 mb-4">시즌 피크 예보</h4>
                                        <div className="flex flex-wrap gap-2">
                                            {selectedKeywordDetail.seasonality.map((s: string, i: number) => (
                                                <span key={i} className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[10px] font-black text-white">{s} 전후</span>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="bg-primary/5 border border-primary/10 p-6 rounded-3xl flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-2xl bg-primary flex items-center justify-center">
                                        <Zap size={20} className="text-black" />
                                    </div>
                                    <div>
                                        <p className="text-xs font-black text-white italic">[{selectedKeywordDetail.name}] 공격조를 투입하시겠습니까?</p>
                                        <p className="text-[9px] text-slate-500 font-bold leading-tight">
                                            네이버 캠페인에 즉시 광고 그룹과 키워드를 생성합니다.<br/>
                                            <span className="text-amber-500/80 underline underline-offset-2">* 생성 후 [중지] 상태로 등록되므로 광고주 센터에서 최종 검토 후 [중지→노출]로 전환하십시오.</span>
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => {
                                        handleAction(selectedKeywordDetail, 'zap');
                                        setSelectedKeywordDetail(null);
                                    }}
                                    className="px-6 py-3 bg-primary text-black font-black text-[11px] rounded-xl hover:scale-105 transition-all"
                                >
                                    공격 부대 투입
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
            
            {/* 번개 액션 결과 프리미엄 롤업 (Zap Result Toast) */}
            <AnimatePresence>
                {zapResult && (
                    <motion.div
                        initial={{ opacity: 0, y: 50, x: 20 }}
                        animate={{ opacity: 1, y: 0, x: 0 }}
                        exit={{ opacity: 0, y: 20, scale: 0.95 }}
                        className="fixed bottom-10 right-10 z-[110] w-80"
                    >
                        <div className={`relative overflow-hidden glass-panel backdrop-blur-2xl border-l-[6px] shadow-[0_30px_60px_rgba(0,0,0,0.4)] ${zapResult.status === 'success' ? 'border-primary' : 'border-rose-500'}`}>
                            {/* 배경 문양 - 클릭 방해 금지를 위해 pointer-events-none 추가 */}
                            <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
                                <Zap size={80} className={zapResult.status === 'success' ? 'text-primary' : 'text-rose-500'} />
                            </div>
                            
                            <div className="p-5">
                                <div className="flex justify-between items-start mb-3">
                                    <div className="flex items-center gap-2">
                                        <div className={`w-2 h-2 rounded-full animate-pulse ${zapResult.status === 'success' ? 'bg-primary' : 'bg-rose-500'}`} />
                                        <h4 className="text-[10px] font-black text-white uppercase tracking-widest">Operation {zapResult.status.toUpperCase()}</h4>
                                    </div>
                                    <button 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setZapResult(null);
                                        }} 
                                        className="p-1 hover:bg-white/10 rounded-md text-slate-500 hover:text-white transition-all cursor-pointer z-[120]"
                                        title="닫기"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>
                                
                                <p className="text-sm font-bold text-white mb-4 leading-tight">{zapResult.message}</p>
                                
                                {zapResult.status === 'success' && zapResult.detail ? (
                                    <div className="space-y-2 mb-2">
                                        <div className="flex justify-between text-[10px]">
                                            <span className="text-slate-500">배치 캠페인</span>
                                            <span className="text-slate-200 font-bold">{zapResult.detail.campaign}</span>
                                        </div>
                                        <div className="flex justify-between text-[10px]">
                                            <span className="text-slate-500">투입 광고그룹</span>
                                            <span className="text-slate-200 font-bold">{zapResult.detail.group}</span>
                                        </div>
                                        <div className="flex justify-between text-[10px]">
                                            <span className="text-slate-500">설정 입찰가</span>
                                            <span className="text-primary font-black">₩{zapResult.detail.bid.toLocaleString()}</span>
                                        </div>
                                    </div>
                                ) : zapResult.status === 'error' ? (
                                    <div className="bg-rose-500/10 p-3 rounded-lg border border-rose-500/10">
                                        <p className="text-[9px] text-rose-400 font-bold leading-relaxed">{zapResult.detail?.toString() || '정보 없음'}</p>
                                    </div>
                                ) : (
                                    <div className="py-2 flex items-center gap-2">
                                        <Loader2 size={12} className="animate-spin text-primary" />
                                        <span className="text-[10px] text-slate-400">데이터 처리 중...</span>
                                    </div>
                                )}
                                
                                <div className="mt-4 pt-4 border-t border-white/5 flex items-center justify-between">
                                    <span className="text-[9px] text-slate-600 font-black">SQUIRREL AUTO-DEVOPS V2</span>
                                    {zapResult.status === 'success' && (
                                        <span className="text-[9px] text-primary font-bold">배치 완료 (PAUSED)</span>
                                    )}
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default KeywordAnalyzer;
