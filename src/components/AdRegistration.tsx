import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { naverAdApi } from '../services/naverApi';

interface AdRegistrationProps {
    userId?: string;
}

const AdRegistration: React.FC<AdRegistrationProps> = ({ userId }) => {
    const [currentStep, setCurrentStep] = useState(1);
    const [submitting, setSubmitting] = useState(false);
    const [formData, setFormData] = useState({
        type: 'powerlink',
        name: '',
        websiteUrl: '', // 파워링크용 사이트 주소
        shoppingId: '', // 쇼핑검색용 상품 ID/주소
        budget: '50000',
        startDate: '',
        endDate: '',
        keywords: ['네이버 광고', '마케팅 자동화'],
        title: '',
        description: '',
    });

    const nextStep = () => {
        if (currentStep === 1) {
            if (!formData.name) {
                alert('대표님! 캠페인 전략 명칭을 입력해 주셔야 작전 지도가 그려집니다! 🫡');
                return;
            }
            if (formData.type === 'powerlink' && !formData.websiteUrl) {
                alert('대표님! 파워링크는 사이트 주소(URL) 보급로가 필수입니다! 🛰️');
                return;
            }
            if (formData.type === 'shopping' && !formData.shoppingId) {
                alert('대표님! 쇼핑검색은 상품ID나 링크가 없으면 물건을 팔 수가 없습니다! 🛒');
                return;
            }
        }

        if (currentStep === 4) {
            handleSubmit();
            return;
        }
        setCurrentStep(prev => Math.min(prev + 1, 4));
    };

    const prevStep = () => setCurrentStep(prev => Math.max(prev - 1, 1));

    const handleSubmit = async () => {
        setSubmitting(true);
        try {
            console.log('실전 네이버 API 캠페인 생성 기동!');

            // 캠페인 생성
            const campaignData = {
                name: formData.name,
                type: formData.type === 'powerlink' ? 'WEB_SITE' : 'SHOPPING',
                dailyBudget: parseInt(formData.budget) || 0
            };

            await naverAdApi.createCampaign(campaignData, userId);

            alert('대표님! 작전 성공입니다! 🚀\n새 광고 캠페인이 네이버 서버에 성공적으로 등록되었습니다.\n현재 [일시정지] 상태로 생성되었으니 관리자 화면에서 상세 설정을 마무리해 주십시오!');
            setCurrentStep(1); // 초기화
        } catch (err: any) {
            console.error('API 발사 실패:', err);
            alert(`발사 오류 보고: ${err.message || '네이버 통신 장애'}\n네이버 서버와 통신 중 문제가 발생했습니다!`);
        } finally {
            setSubmitting(false);
        }
    };

    const steps = [
        { id: 1, label: '전략 유형/대상', icon: 'ads_click' },
        { id: 2, label: '타겟/키워드', icon: 'psychology' },
        { id: 3, label: '예산/일정', icon: 'calendar_month' },
        { id: 4, label: '광고 소재', icon: 'article' },
    ];

    return (
        <div className="max-w-5xl mx-auto space-y-12 pb-40 px-6 md:px-0">
            {/* Premium Step Header */}
            <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-panel p-10 relative overflow-hidden"
            >
                <div className="absolute top-0 left-0 w-full h-1.5 bg-white/5">
                    <motion.div
                        className="h-full bg-primary shadow-[0_0_20px_#03c75a]"
                        initial={{ width: '25%' }}
                        animate={{ width: `${(currentStep / 4) * 100}%` }}
                        transition={{ duration: 0.8, ease: "circOut" }}
                    />
                </div>
                <div className="flex justify-between items-center relative z-10">
                    {steps.map((step) => (
                        <div key={step.id} className="flex flex-col items-center gap-4">
                            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-700 ${currentStep >= step.id ? 'bg-primary text-black shadow-[0_0_25px_rgba(3,199,90,0.4)] scale-110' : 'bg-white/5 text-slate-600 border border-white/5'}`}>
                                <span className="material-symbols-outlined text-2xl font-black">{step.icon}</span>
                            </div>
                            <p className={`text-[11px] font-black uppercase tracking-[0.2em] ${currentStep >= step.id ? 'text-primary' : 'text-slate-700'}`}>{step.label}</p>
                        </div>
                    ))}
                </div>
            </motion.div>

            {/* Dynamic Content Area */}
            <AnimatePresence mode="wait">
                <motion.div
                    key={currentStep}
                    initial={{ opacity: 0, x: 30 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -30 }}
                    transition={{ duration: 0.5, ease: "circOut" }}
                    className="min-h-[600px]"
                >
                    {currentStep === 1 && (
                        <div className="space-y-10">
                            <div className="flex items-center gap-6 border-l-8 border-primary pl-8 py-2">
                                <div className="space-y-1">
                                    <h2 className="text-4xl font-black text-white tracking-tighter italic">어떤 작전을 시작할까요?</h2>
                                    <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">네이버 광고 유형을 선택하고 핵심 보급로를 설정하십시오.</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                                {[
                                    { id: 'powerlink', label: '파워링크', desc: '웹사이트 검색 광고', icon: 'search', color: '#03c75a' },
                                    { id: 'shopping', label: '쇼핑검색', desc: '상품 검색/카탈로그', icon: 'shopping_bag', color: '#3b82f6' },
                                    { id: 'brand', label: '브랜드검색', desc: '브랜드 랜드마크', icon: 'diamond', color: '#f59e0b' },
                                    { id: 'place', label: '플레이스', desc: '지역 기반 지도 광고', icon: 'location_on', color: '#ef4444' },
                                ].map((type) => (
                                    <button
                                        key={type.id}
                                        onClick={() => setFormData({ ...formData, type: type.id })}
                                        className={`glass-panel p-8 text-left transition-all relative group overflow-hidden ${formData.type === type.id ? 'bg-primary/10 border-primary shadow-[0_0_40px_rgba(3,199,90,0.1)]' : 'bg-white/[0.03] border-white/5 hover:border-white/10'}`}
                                    >
                                        <div className={`w-12 h-12 rounded-xl mb-6 flex items-center justify-center transition-all duration-500 ${formData.type === type.id ? 'bg-primary text-black' : 'bg-white/10 text-white/40 group-hover:text-white'}`}>
                                            <span className="material-symbols-outlined font-black">{type.icon}</span>
                                        </div>
                                        <p className="text-lg font-black text-white mb-2">{type.label}</p>
                                        <p className="text-[11px] text-slate-500 font-bold leading-relaxed">{type.desc}</p>
                                        {formData.type === type.id && (
                                            <div className="absolute top-4 right-4 animate-pulse">
                                                <div className="w-2.5 h-2.5 rounded-full bg-primary shadow-[0_0_15px_#03c75a]" />
                                            </div>
                                        )}
                                    </button>
                                ))}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="glass-panel p-10 space-y-6">
                                    <div className="flex items-center gap-3 mb-2">
                                        <span className="material-symbols-outlined text-primary text-sm">edit_note</span>
                                        <label className="text-[11px] font-black text-slate-500 uppercase tracking-[0.2em]">캠페인 작전 명칭</label>
                                    </div>
                                    <input
                                        className="w-full bg-white/[0.03] border border-white/5 rounded-2xl h-16 px-8 text-lg font-black text-white placeholder:text-white/5 focus:outline-none focus:border-primary/40 focus:bg-white/[0.05] transition-all"
                                        placeholder="익월 주력 상품 총공세 작전"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    />
                                    <p className="text-[10px] text-slate-600 font-bold italic">* 네이버 광고 관리자에서 식별하기 쉬운 이름을 권장합니다.</p>
                                </div>

                                <motion.div
                                    key={formData.type}
                                    initial={{ opacity: 0, scale: 0.95 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    className="glass-panel p-10 space-y-6 border-primary/20 bg-primary/[0.02]"
                                >
                                    <div className="flex items-center gap-3 mb-2">
                                        <span className="material-symbols-outlined text-primary text-sm">
                                            {formData.type === 'powerlink' ? 'language' : 'shopping_cart'}
                                        </span>
                                        <label className="text-[11px] font-black text-slate-500 uppercase tracking-[0.2em]">
                                            {formData.type === 'powerlink' ? '핵심 보급로 (사이트 URL)' : '타겟 상품 정보 (상품 ID 또는 링크)'}
                                        </label>
                                    </div>

                                    {formData.type === 'powerlink' ? (
                                        <input
                                            className="w-full bg-white/[0.03] border border-primary/20 rounded-2xl h-16 px-8 text-lg font-black text-white placeholder:text-white/5 focus:outline-none focus:border-primary focus:bg-white/[0.05] transition-all shadow-[inset_0_0_20px_rgba(3,199,90,0.05)]"
                                            placeholder="https://www.example.com"
                                            value={formData.websiteUrl}
                                            onChange={(e) => setFormData({ ...formData, websiteUrl: e.target.value })}
                                        />
                                    ) : (
                                        <input
                                            className="w-full bg-white/[0.03] border border-primary/20 rounded-2xl h-16 px-8 text-lg font-black text-white placeholder:text-white/5 focus:outline-none focus:border-primary focus:bg-white/[0.05] transition-all shadow-[inset_0_0_20px_rgba(3,199,90,0.05)]"
                                            placeholder="상품번호 12345678 또는 상품URL"
                                            value={formData.shoppingId}
                                            onChange={(e) => setFormData({ ...formData, shoppingId: e.target.value })}
                                        />
                                    )}
                                    <p className="text-[10px] text-primary/60 font-bold italic tracking-tighter">
                                        * {formData.type === 'powerlink' ? '광고 클릭 시 이동할 최종 목적지 주소를 입력하세요.' : '네이버 쇼핑에 등록된 정확한 상품 정보를 입력해야 합니다.'}
                                    </p>
                                </motion.div>
                            </div>
                        </div>
                    )}

                    {currentStep === 2 && (
                        <div className="space-y-10">
                            <div className="flex items-center gap-6 border-l-8 border-secondary pl-8 py-2">
                                <div className="space-y-1">
                                    <h2 className="text-4xl font-black text-white tracking-tighter italic">타겟 대상을 포착하세요</h2>
                                    <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">지역, 성별, 연령 및 핵심 키워드를 정밀하게 세팅합니다.</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="glass-panel p-10 space-y-8 bg-white/[0.02]">
                                    <div className="flex items-center justify-between border-b border-white/5 pb-6">
                                        <h4 className="text-base font-black text-white italic tracking-tight">표준 타겟팅 프로필</h4>
                                        <span className="material-symbols-outlined text-secondary">radar</span>
                                    </div>
                                    <div className="space-y-4">
                                        {[
                                            { label: '전국 모든 지역 노출', sub: '특정 지역 제외 및 집중 가능', active: true },
                                            { label: '성별 무관/통합 노출', sub: '남성/여성 선호도 최적화', active: true },
                                            { label: '전연령대 공략 작전', sub: '핵심 구매층 집중 노출 예정', active: true },
                                        ].map((t, i) => (
                                            <div key={i} className="flex items-center gap-6 p-6 rounded-2xl bg-white/[0.03] border border-white/5 hover:border-white/10 transition-all">
                                                <div className="w-6 h-6 rounded-full border-2 border-primary flex items-center justify-center">
                                                    <div className="w-2.5 h-2.5 rounded-full bg-primary shadow-[0_0_8px_#03c75a]" />
                                                </div>
                                                <div>
                                                    <p className="text-sm font-black text-white mb-0.5">{t.label}</p>
                                                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">{t.sub}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="glass-panel p-10 space-y-8">
                                    <div className="flex items-center justify-between border-b border-white/5 pb-6">
                                        <h4 className="text-base font-black text-white italic tracking-tight">핵심 침투 키워드</h4>
                                        <span className="material-symbols-outlined text-primary">key_visual</span>
                                    </div>
                                    <div className="flex flex-wrap gap-3">
                                        {formData.keywords.map((kw, i) => (
                                            <motion.div
                                                key={i}
                                                whileHover={{ scale: 1.05 }}
                                                className="px-6 py-3 rounded-xl bg-primary/10 border border-primary/30 text-primary text-[11px] font-black tracking-widest flex items-center gap-3"
                                            >
                                                #{kw}
                                                <span className="material-symbols-outlined text-xs cursor-pointer hover:text-white">close</span>
                                            </motion.div>
                                        ))}
                                        <div className="px-6 py-3 rounded-xl bg-white/5 border border-dashed border-white/20 text-slate-500 text-[11px] font-black tracking-widest flex items-center gap-2 cursor-pointer hover:border-white/40 hover:text-white transition-all">
                                            <span className="material-symbols-outlined text-sm">add</span> 키워드 보급
                                        </div>
                                    </div>
                                    <div className="p-6 rounded-2xl bg-[#03c75a]/5 border border-[#03c75a]/10">
                                        <p className="text-[10px] text-slate-400 font-bold leading-relaxed italic">
                                            * 인공지능이 대표님의 상품을 분석하여 가장 전환율이 높을 것으로 예상되는 골든 키워드를 선별 중입니다.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {currentStep === 3 && (
                        <div className="space-y-10">
                            <div className="flex items-center gap-6 border-l-8 border-accent pl-8 py-2">
                                <div className="space-y-1">
                                    <h2 className="text-4xl font-black text-white tracking-tighter italic">작전 물자 보급 설정</h2>
                                    <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">한정된 자원을 효율적으로 배분하여 승기를 잡으십시오.</p>
                                </div>
                            </div>

                            <div className="glass-panel p-12 bg-gradient-to-br from-white/[0.03] to-transparent space-y-12">
                                <div className="space-y-8">
                                    <div className="flex justify-between items-end">
                                        <div>
                                            <label className="text-[11px] font-black text-slate-500 uppercase tracking-[0.2em] mb-4 block">일일 투입 광고비 (Budget)</label>
                                            <p className="text-5xl font-black text-white italic tracking-tighter">₩{parseInt(formData.budget).toLocaleString()}</p>
                                        </div>
                                        <div className="text-right">
                                            <span className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-[10px] font-black text-accent uppercase tracking-widest">권장 예산 편성 중</span>
                                        </div>
                                    </div>
                                    <input
                                        type="range"
                                        min="10000"
                                        max="1000000"
                                        step="10000"
                                        value={formData.budget}
                                        onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
                                        className="w-full h-3 bg-white/10 rounded-full appearance-none cursor-pointer accent-primary"
                                    />
                                    <div className="flex justify-between text-[10px] font-black text-slate-700 uppercase tracking-widest">
                                        <span>Min 10,000</span>
                                        <span>Max 1,000,000+</span>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-8 border-t border-white/5">
                                    <div className="space-y-4">
                                        <label className="text-[11px] font-black text-slate-500 uppercase tracking-[0.2em]">작전 개시일</label>
                                        <div className="relative">
                                            <input type="date" className="w-full bg-white/[0.03] border border-white/5 rounded-2xl h-16 px-8 text-white font-black focus:outline-none focus:border-primary/40 transition-all [color-scheme:dark]" />
                                        </div>
                                    </div>
                                    <div className="space-y-4">
                                        <label className="text-[11px] font-black text-slate-500 uppercase tracking-[0.2em]">작전 종료일</label>
                                        <div className="px-8 h-16 rounded-2xl bg-white/5 border border-dashed border-white/10 flex items-center justify-center text-slate-500 text-xs font-black tracking-widest hover:text-white cursor-pointer transition-all">
                                            종료일 설정 없음 (상시 가동)
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {currentStep === 4 && (
                        <div className="space-y-10">
                            <div className="flex items-center gap-6 border-l-8 border-white pl-8 py-2">
                                <div className="space-y-1">
                                    <h2 className="text-4xl font-black text-white tracking-tighter italic">최종 광고 탄환 장전</h2>
                                    <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">고객의 눈을 사로잡을 강력한 소재를 완성하십시오.</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                                <div className="space-y-8">
                                    <div className="glass-panel p-10 space-y-8 bg-white/[0.02]">
                                        <div className="space-y-4">
                                            <label className="text-[11px] font-black text-slate-500 uppercase tracking-[0.2em]">광고 헤드라인 (타이틀)</label>
                                            <input
                                                className="w-full bg-white/[0.03] border border-white/5 rounded-2xl h-16 px-8 text-lg font-black text-white placeholder:text-white/5 focus:outline-none focus:border-primary transition-all"
                                                placeholder="[공식] 업계 1위 마케팅 자동화 솔루션"
                                                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                                            />
                                        </div>
                                        <div className="space-y-4">
                                            <label className="text-[11px] font-black text-slate-500 uppercase tracking-[0.2em]">작전 설명 (디스크립션)</label>
                                            <textarea
                                                className="w-full bg-white/[0.03] border border-white/5 rounded-2xl h-32 p-8 text-base font-black text-white placeholder:text-white/5 focus:outline-none focus:border-primary transition-all resize-none"
                                                placeholder="지금 바로 네이버 광고의 신세계를 경험하십시오. 15년 베테랑의 노하우를 담았습니다."
                                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                    <div className="p-6 rounded-2xl bg-primary/10 border border-primary/20 flex items-center gap-4">
                                        <span className="material-symbols-outlined text-primary">auto_awesome</span>
                                        <p className="text-[11px] font-black text-primary uppercase tracking-widest">AI 부장이 클릭률이 40% 더 높은 소재로 자동 튜닝 중입니다.</p>
                                    </div>
                                </div>

                                <div className="space-y-8">
                                    <label className="text-[11px] font-black text-slate-500 uppercase tracking-[0.2em] ml-2">실시간 프리뷰 (미리보기)</label>
                                    <div className="glass-panel p-10 bg-white border border-white/10 shadow-[0_30px_60px_rgba(0,0,0,0.5)]">
                                        <div className="space-y-4">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">광고</span>
                                                <p className="text-xl font-black text-[#0068ff] hover:underline cursor-pointer tracking-tight">
                                                    {formData.title || '광고 타이틀이 여기에 표시됩니다'}
                                                </p>
                                            </div>
                                            <p className="text-sm font-medium text-slate-700 leading-relaxed">
                                                {formData.description || '광고 설명 문구가 여기에 표시되어 고객을 유혹하게 됩니다.'}
                                            </p>
                                            <p className="text-xs font-bold text-[#0068ff] border-t border-slate-100 pt-4">
                                                {formData.type === 'powerlink' ? formData.websiteUrl : `상품번호: ${formData.shoppingId}`}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="glass-panel p-8 bg-[#0b0e0f] border-primary/20 flex items-center justify-between">
                                        <div className="space-y-1">
                                            <p className="text-[10px] font-black text-primary uppercase tracking-widest">작전 승인 준비 완료</p>
                                            <p className="text-xs font-bold text-white tracking-widest uppercase">Launch Operations?</p>
                                        </div>
                                        <span className="material-symbols-outlined text-primary text-3xl animate-pulse">rocket</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </motion.div>
            </AnimatePresence>

            {/* Navigation Buttons */}
            <div className="flex justify-between items-center pt-10 border-t border-white/5">
                <button
                    onClick={prevStep}
                    disabled={currentStep === 1 || submitting}
                    className={`flex items-center gap-3 px-10 py-5 rounded-2xl font-black text-xs uppercase tracking-widest transition-all ${currentStep === 1 ? 'opacity-0 pointer-events-none' : 'text-slate-500 hover:text-white hover:bg-white/5'}`}
                >
                    <span className="material-symbols-outlined text-sm">arrow_back_ios</span> 이전 단계
                </button>

                <button
                    onClick={nextStep}
                    disabled={submitting}
                    className="premium-btn min-w-[280px] h-20"
                >
                    {submitting ? (
                        <div className="flex items-center gap-3">
                            <div className="w-5 h-5 border-4 border-black border-t-transparent rounded-full animate-spin" />
                            <span className="italic uppercase">발사 중...</span>
                        </div>
                    ) : (
                        <div className="flex items-center gap-3">
                            <span className="italic uppercase">{currentStep === 4 ? '작전 최종 발사' : '다음 전술 단계로'}</span>
                            <span className="material-symbols-outlined font-black">
                                {currentStep === 4 ? 'rocket_launch' : 'arrow_forward_ios'}
                            </span>
                        </div>
                    )}
                </button>
            </div>
        </div>
    );
};

export default AdRegistration;
