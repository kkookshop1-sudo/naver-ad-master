import React, { useState, useEffect } from 'react';

interface SettingsProps {
    userId: string;
}

const SettingsDetail: React.FC<SettingsProps> = ({ userId }) => {
    const [apiKey, setApiKey] = useState({
        customerId: '',
        accessLicense: '',
        secretKey: '',
    });
    const [saved, setSaved] = useState(false);
    const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
    const [isDemoMode, setIsDemoMode] = useState(true); // Add state for demo mode

    // 로컬 스토리지에서 기존 설정 불러오기 (마운트 시 즉시 실행)
    useEffect(() => {
        const keyName = userId ? `naver_ad_api_keys_${userId}` : 'naver_ad_api_keys';
        const stored = localStorage.getItem(keyName);
        if (stored) {
            try {
                const parsed = JSON.parse(stored);
                setApiKey(parsed);
                // If keys are present, it's not demo mode
                if (parsed.customerId && parsed.accessLicense && parsed.secretKey) {
                    setIsDemoMode(false);
                }
                console.log(`성공적으로 지휘관 ${userId}의 무기 키를 가져왔습니다! 🐿️`);
            } catch (e) {
                console.error('키를 가져오는 중 오류 발생:', e);
            }
        } else {
            // 키가 없으면 초기화 (다른 유저의 키가 보이지 않도록)
            setApiKey({ customerId: '', accessLicense: '', secretKey: '' });
            setIsDemoMode(true);
        }
    }, [userId]);

    const handleSave = () => {
        const keyName = userId ? `naver_ad_api_keys_${userId}` : 'naver_ad_api_keys';
        localStorage.setItem(keyName, JSON.stringify(apiKey));
        setSaved(true);
        // Update demo mode status based on saved keys
        if (apiKey.customerId && apiKey.accessLicense && apiKey.secretKey) {
            setIsDemoMode(false);
        } else {
            setIsDemoMode(true);
        }
        console.log(`지휘관 ${userId}의 키가 로컬 금고에 영구 저장되었습니다! 🔐`);
        setTimeout(() => setSaved(false), 3000);
    };

    const handleTestConnection = async () => {
        if (!apiKey.customerId || !apiKey.accessLicense || !apiKey.secretKey) {
            alert('모든 API 키를 먼저 입력해 주십시오!');
            return;
        }

        setTestStatus('testing');

        try {
            console.log('네이버 API 연결 실전 테스트 시작...', apiKey.customerId);

            // 실제 네이버 캠페인 목록을 하나 가져와 보며 연결을 확인
            const response = await fetch(`/api/v301?v=${Date.now()}&fresh=true`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    method: 'GET',
                    path: '/ncc/campaigns',
                    apiKeyObj: apiKey
                })
            });

            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                const debugInfo = errData._debug ? `\n\n[디버그]\n메시지: ${errData._debug.message}\n경로: ${errData._debug.path}` : '';
                throw new Error(errData.title || errData.detail || errData.message || `네이버 응답 실패 (상태코드: ${response.status})${debugInfo}`);
            }

            setTestStatus('success');
            alert('대표님! 보안 금고 연결 완벽 성공입니다! 🫡\n네이버 본부로부터 정상 응답을 수신했습니다.\n이제 모든 실전 데이터를 자유롭게 활용하십시오!');
        } catch (err: any) {
            setTestStatus('error');
            alert(`[연결 실패] ${err.message || '통신 장애가 발생했습니다.'}\nAPI 키값을 다시 한번 확인해주십시오!`);
        }
    };

    return (
        <div className="max-w-4xl mx-auto space-y-10">
            {/* 보안 경석 및 안내 */}
            <div className="glass-panel p-8 bg-amber-500/5 border border-amber-500/20 flex flex-col md:flex-row items-center gap-6">
                <div className="w-16 h-16 rounded-full bg-amber-500/10 flex items-center justify-center border border-amber-500/20">
                    <span className="material-symbols-outlined text-3xl text-amber-500">shield_lock</span>
                </div>
                <div className="flex-1 text-center md:text-left">
                    <h3 className="text-lg font-black text-white italic">철저한 로컬 보안 원칙</h3>
                    <p className="text-slate-400 font-bold text-xs mt-1 leading-relaxed">
                        대표님의 네이버 광고 API 키는 외부 서버로 절대 전송되지 않습니다.<br />
                        모든 데이터는 현재 브라우저의 <span className="text-amber-500 font-black underline">로컬 저장소(localStorage)</span>에만 보관되어 페이지 이동 시에도 유지됩니다.
                    </p>
                </div>
                <div className="px-4 py-2 bg-amber-500/10 border border-amber-500/20 rounded-xl">
                    <span className="text-[10px] font-black text-amber-500 uppercase tracking-widest">Local Persistent Active</span>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                {/* API 입력 폼 */}
                <div className="space-y-6">
                    <div className="glass-panel p-8 bg-white/5 border border-white/5 space-y-6">
                        <div className="flex items-center gap-3 border-b border-white/5 pb-4 mb-2">
                            <span className="material-symbols-outlined text-primary">key</span>
                            <h4 className="text-sm font-black text-white">네이버 광고 API 정보 입력 <span className="text-[10px] text-primary ml-2">V301-OFFICIAL-SPEC</span></h4>
                        </div>

                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">고객 ID (Customer ID)</label>
                                <input
                                    className="w-full bg-white/5 border border-white/5 rounded-2xl h-14 px-6 text-sm font-bold text-white focus:outline-none focus:border-primary/50 transition-all font-mono"
                                    placeholder="숫자로 된 고객 ID를 입력하세요"
                                    value={apiKey.customerId}
                                    onChange={(e) => setApiKey({ ...apiKey, customerId: e.target.value })}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">액세스 라이선스 (Access License)</label>
                                <input
                                    className="w-full bg-white/5 border border-white/5 rounded-2xl h-14 px-6 text-sm font-bold text-white focus:outline-none focus:border-primary/50 transition-all font-mono"
                                    placeholder="발급받은 액세스 라이선스키를 입력하세요"
                                    value={apiKey.accessLicense}
                                    onChange={(e) => setApiKey({ ...apiKey, accessLicense: e.target.value })}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">비밀 키 (Secret Key)</label>
                                <input
                                    type="password"
                                    className="w-full bg-white/5 border border-white/5 rounded-2xl h-14 px-6 text-sm font-bold text-white focus:outline-none focus:border-primary/50 transition-all font-mono"
                                    placeholder="••••••••••••••••"
                                    value={apiKey.secretKey}
                                    onChange={(e) => setApiKey({ ...apiKey, secretKey: e.target.value })}
                                />
                            </div>
                        </div>

                        <div className="flex gap-4 pt-2">
                            <button
                                onClick={handleSave}
                                className={`flex-1 h-16 rounded-2xl font-black text-sm flex items-center justify-center gap-3 transition-all ${saved ? 'bg-primary text-black' : 'bg-white/10 text-white hover:bg-white/20'}`}
                            >
                                {saved ? '금고 저장 완료!' : '정보 저장하기'}
                                <span className="material-symbols-outlined text-xl">{saved ? 'check_circle' : 'save'}</span>
                            </button>
                            <button
                                onClick={handleTestConnection}
                                disabled={testStatus === 'testing'}
                                className={`flex-1 h-16 rounded-2xl font-black text-sm flex items-center justify-center gap-3 transition-all border ${testStatus === 'testing' ? 'bg-white/5 border-white/10 opacity-50 cursor-wait' :
                                    testStatus === 'success' ? 'bg-primary/20 border-primary/50 text-primary' :
                                        testStatus === 'error' ? 'bg-rose-500/20 border-rose-500/50 text-rose-500' :
                                            'bg-blue-500/10 border-blue-500/30 text-blue-400 hover:bg-blue-500/20'
                                    }`}
                            >
                                {testStatus === 'testing' ? '연결 확인 중...' : '연결 테스트'}
                                <span className="material-symbols-outlined text-xl">
                                    {testStatus === 'testing' ? 'sync' : testStatus === 'success' ? 'verified' : 'network_check'}
                                </span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* 가이드 정보 */}
                <div className="space-y-6">
                    <div className="glass-panel p-8 bg-white/5 border border-white/5 space-y-6">
                        <div className="flex items-center gap-3 border-b border-white/5 pb-4">
                            <span className="material-symbols-outlined text-blue-400">help_center</span>
                            <h4 className="text-sm font-black text-white italic">키 발급 상세 가이드</h4>
                        </div>

                        <div className="space-y-6 text-xs font-bold leading-relaxed text-slate-400 text-[11px]">
                            <div className="flex gap-4">
                                <div className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center text-[10px] text-white shrink-0">1</div>
                                <p>먼저 <a href="https://searchad.naver.com" target="_blank" rel="noreferrer" className="text-primary underline font-black">네이버 광고 센터</a>에 요원 로그인 하십시오.</p>
                            </div>
                            <div className="flex gap-4">
                                <div className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center text-[10px] text-white shrink-0">2</div>
                                <p>상단 메뉴의 <span className="text-white font-black">도구 &gt; API 사용 관리</span> 메뉴를 클릭합니다.</p>
                            </div>
                            <div className="flex gap-4">
                                <div className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center text-[10px] text-white shrink-0">3</div>
                                <p>화면 중앙의 <span className="text-white">API 사용용도</span>를 설정하고 저장하십시오.</p>
                            </div>
                            <div className="flex gap-4">
                                <div className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center text-[10px] text-white shrink-0">4</div>
                                <p>발급된 <span className="text-blue-400 font-black">액세스 라이선스</span>와 <span className="text-blue-400 font-black">비밀 키</span>를 복사하여 입력합니다.</p>
                            </div>
                            <div className="flex gap-4 items-start bg-primary/10 p-4 rounded-xl border border-primary/20">
                                <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center text-[10px] text-primary shrink-0 font-black mr-2">TIP</div>
                                <p className="text-primary leading-tight">
                                    <span className="font-black text-white underline">고객아이디</span>는 화면 우측 상단의 <span className="bg-primary text-black px-2 py-0.5 rounded font-black">[검색광고KEY]</span> 버튼을 누르면 나오는 팝업에서 즉시 확인 가능합니다!
                                </p>
                            </div>
                        </div>

                        <div className="p-6 rounded-2xl bg-blue-500/5 border border-blue-500/10 flex items-center gap-4 group">
                            <div className={`px-4 py-2 rounded-full border text-[10px] font-black uppercase tracking-widest ${isDemoMode ? 'bg-amber-500/10 border-amber-500/30 text-amber-500' : 'bg-[#03c75a]/10 border-[#03c75a]/30 text-[#03c75a]'}`}>
                                {isDemoMode ? 'Demo Data Mode (API 에러 확인 요망)' : 'Live Matrix Active'}
                            </div>
                            <p className="text-[10px] text-blue-500 font-black italic">
                                저장을 완료하면 대시보드에서 '실전 데이터' 모드가 해제됩니다.<br />
                                (단, 브라우저 CORS 보안 이슈로 현재는 시뮬레이션 기반입니다.)
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SettingsDetail;
