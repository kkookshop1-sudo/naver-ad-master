import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Dashboard from './components/Dashboard';
import AdRegistration from './components/AdRegistration';
import Auth from './components/Auth';
import AdminPanel from './components/AdminPanel';
import Settings from './components/Settings';
import KeywordAnalyzer from './components/KeywordAnalyzer';
import Report from './components/Report';

// Membership Types
type MembershipType = 'FREE' | 'PREMIUM' | 'VVIP';

const App: React.FC = () => {
  // 게스트 모드로 즉시 입장 가능하게 설정
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userId, setUserId] = useState(''); // 지휘관 고유 ID
  const [userName, setUserName] = useState('');
  const [membership, setMembership] = useState<MembershipType>('FREE');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isAdminMode, setIsAdminMode] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showGuide, setShowGuide] = useState(true); // 가이드 모드 활성화
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Load membership and guide preference from local storage
  useEffect(() => {
    const savedMembership = localStorage.getItem('user_membership');
    if (savedMembership) {
      const migrated = (savedMembership === 'BASIC') ? 'FREE' : savedMembership;
      setMembership(migrated as MembershipType);
    }

    // 가이드 표시 여부 체크
    const hideGuide = localStorage.getItem('hide_onboarding_guide');
    if (hideGuide === 'true') {
      setShowGuide(false);
    }
  }, []);

  const handleCloseGuide = () => {
    setShowGuide(false);
    localStorage.setItem('hide_onboarding_guide', 'true');
  };

  const handleLogin = (id: string, pw: string) => {
    const inputId = id.trim();
    const inputPw = pw.trim();

    // 1. 등록된 모든 지휘관 목록 확보 (로컬 스토리지 기반 목업 데이터베이스)
    let users = JSON.parse(localStorage.getItem('registered_users') || '[]');
    if (!Array.isArray(users)) users = [];
    
    // [보수] 대표님 계정 (wangyss) 강제 복구 및 상시 활성화 로직 강화
    const adminId = 'wangyss';
    const adminPw = '88fkdlxm';
    const adminAccount = { 
      id: adminId, 
      pw: adminPw, 
      name: '최고통제관', 
      isAdmin: true, 
      level: 'VVIP',
      email: 'admin@naverAd.master'
    };

    // 만약 입력한 정보가 관리자 정보와 일치한다면, 무조건 로그인 성공 처리 및 데이터 보정
    if (inputId === adminId && inputPw === adminPw) {
      const adminIndex = users.findIndex((u: any) => u.id === adminId);
      if (adminIndex === -1) {
        users.unshift(adminAccount);
      } else {
        // 기존 정보가 있더라도 비밀번호나 등급 등을 최신화
        users[adminIndex] = { ...users[adminIndex], ...adminAccount };
      }
      localStorage.setItem('registered_users', JSON.stringify(users));
    }

    const userEntry = users.find((u: any) => u.id === inputId);

    if (userEntry && (userEntry.pw === inputPw || userEntry.password === inputPw)) {
      setUserId(userEntry.id);
      setUserName(userEntry.name || userEntry.id);
      setIsAdmin(!!userEntry.isAdmin);
      const userLevel = (userEntry.level === 'BASIC') ? 'FREE' : userEntry.level;
      setMembership(userLevel as MembershipType);
      localStorage.setItem('user_membership', userLevel);
      
      // API 설정 여부 확인 -> 없으면 가이드 강제 표시
      const apiKeys = localStorage.getItem(`naver_ad_api_keys_${userEntry.id}`);
      if (!apiKeys) {
        setShowGuide(true);
      } else {
        setShowGuide(false);
      }

      setIsAuthenticated(true);

      // 마지막 방문 기록 업데이트
      const now = new Date();
      userEntry.lastVisit = '방금 전';
      userEntry.lastVisitFull = now.toISOString();
      localStorage.setItem('registered_users', JSON.stringify(users));
      
      // 현재 세션 기록
      localStorage.setItem('last_active_session', JSON.stringify({
        id: id,
        time: now.getTime()
      }));

      return true;
    }

    alert('경고! 등록되지 않은 지휘관입니다. ID와 PW를 확인하십시오!');
    return false;
  };

  const handleUpgrade = () => {
    // PortOne 결제 호출 로직
    const { IMP } = window as any;
    if (!IMP) {
      alert('결제 모듈을 불러오는 중입니다. 잠시만 기다려 주십시오!');
      return;
    }

    // 가맹점 식별코드 (대표님의 코드로 추후 변경 가능)
    IMP.init('imp12345678');

    IMP.request_pay({
      pg: 'kakaopay.TC0ONETIME', // 테스트용 카카오페이
      pay_method: 'card',
      merchant_uid: `order_no_${new Date().getTime()}`,
      name: '전략 지휘실 프리미엄 멤버십',
      amount: 29900,
      buyer_email: 'buyer@example.com',
      buyer_name: userName,
    }, (rsp: any) => {
      if (rsp.success) {
        // 결제 성공 시
        setMembership('PREMIUM');
        localStorage.setItem('user_membership', 'PREMIUM');
        setShowPaymentModal(false);
        alert(`축하드립니다, 대표님! 🚀\n프리미엄 지휘관으로 승격되셨습니다!\n(결제번호: ${rsp.imp_uid})`);
      } else {
        // 결제 실패 혹은 테스트용 강제 승격 (대표님 확인용)
        if (confirm('결제를 진행하지 못했습니다. 테스트 모드로 등업하시겠습니까?')) {
          setMembership('PREMIUM');
          localStorage.setItem('user_membership', 'PREMIUM');
          setShowPaymentModal(false);
          alert('대표님! 테스트 권한으로 프리미엄 승격 완료했습니다! 🫡');
        }
      }
    });
  };

  const handleTabClick = (tabId: string) => {
    // [보안 지침] 사령관님 요청: 프리미엄 및 VVIP만 입입 가능 (나머지 강제 차단)
    const isPremiumCommander = membership === 'PREMIUM' || membership === 'VVIP';
    if ((tabId === 'keyword' || tabId === 'report') && !isPremiumCommander) {
      setShowPaymentModal(true);
      return;
    }
    setActiveTab(tabId);
    setIsAdminMode(false);
  };

  if (!isAuthenticated) {
    return <Auth onLogin={(id, pw) => handleLogin(id, pw)} />;
  }

  return (
    <div className="flex min-h-screen bg-[#0b0e0f] text-slate-300">
      {/* 결제 유도 모달 */}
      <AnimatePresence>
        {showPaymentModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowPaymentModal(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="glass-panel w-full max-w-xl p-10 relative z-10 border-amber-500/30 bg-[#0f1315] overflow-hidden"
            >
              {/* Decoration */}
              <div className="absolute -top-24 -right-24 w-48 h-48 bg-amber-500/30 blur-[100px]" />

              <div className="relative z-10">
                <div className="flex justify-center mb-8">
                  <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-amber-500 to-orange-400 flex items-center justify-center shadow-[0_0_40px_rgba(245,158,11,0.3)]">
                    <span className="material-symbols-outlined text-4xl text-black font-black">workspace_premium</span>
                  </div>
                </div>

                <h2 className="text-3xl font-black text-white text-center tracking-tighter mb-4 italic">
                  PREMIUM MEMBERSHIP
                </h2>
                <p className="text-slate-400 text-center text-sm font-bold leading-relaxed mb-10 px-6">
                  AI 황금 키워드 발굴, 키워드별 심층 분석 리포트 등 <br />
                  지휘관님만을 위한 **최고급 전략 무기**를 잠금 해제하십시오.
                </p>

                <div className="space-y-4 mb-10">
                  {[
                    { name: 'AI 황금 키워드 무제한 발굴', sub: '경쟁률 낮고 전환율 높은 필승 검색어 탐지' },
                    { name: '키워드별 심층 추적 리포트', sub: '단 하나의 단어에서도 새는 돈을 잡습니다' },
                  ].map((feat, i) => (
                    <div key={i} className="flex items-center gap-4 p-4 rounded-2xl bg-white/5 border border-white/5">
                      <span className="material-symbols-outlined text-amber-500">check_circle</span>
                      <div>
                        <p className="text-sm font-black text-white">{feat.name}</p>
                        <p className="text-[10px] text-slate-500 font-bold uppercase">{feat.sub}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col gap-4">
                  <button
                    onClick={handleUpgrade}
                    className="w-full h-20 rounded-2xl bg-[#fee500] text-[#191919] font-black text-lg shadow-[0_15px_30px_rgba(254,229,0,0.2)] hover:scale-[1.02] transition-all flex items-center justify-center gap-3"
                  >
                    <img src="https://upload.wikimedia.org/wikipedia/commons/e/e3/KakaoTalk_logo.svg" alt="kakao" className="w-6 h-6" />
                    카카오페이로 1초 등업 (₩29,900)
                  </button>

                  <div className="grid grid-cols-2 gap-3">
                    <button onClick={handleUpgrade} className="h-14 rounded-xl bg-white/5 border border-white/10 text-white font-bold text-xs hover:bg-white/10 transition-all flex items-center justify-center gap-2">
                      <span className="material-symbols-outlined text-sm">credit_card</span> 신용카드
                    </button>
                    <button onClick={handleUpgrade} className="h-14 rounded-xl bg-white/5 border border-white/10 text-white font-bold text-xs hover:bg-white/10 transition-all flex items-center justify-center gap-2">
                      <span className="material-symbols-outlined text-sm">account_balance_wallet</span> 토스페이
                    </button>
                  </div>

                  <button
                    onClick={() => setShowPaymentModal(false)}
                    className="w-full py-4 text-xs font-bold text-slate-600 hover:text-white transition-all uppercase tracking-widest"
                  >
                    조금 더 살펴보기
                  </button>
                </div>

                <div className="mt-8 pt-8 border-t border-white/5 flex items-center justify-center gap-8 opacity-40 grayscale">
                  <span className="text-[10px] font-black text-white italic">PORTONE SECURED</span>
                  <div className="w-[1px] h-3 bg-white/20"></div>
                  <span className="text-[10px] font-black text-white italic">HACKERSAFE</span>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 고정 프리미엄 사이드바 - 반응형 대응 */}
      <aside className={`w-72 bg-[#0b0e0f] border-r border-white/5 flex flex-col fixed h-full z-50 transition-transform duration-300 lg:translate-x-0 ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>

        <div className="p-8 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#03c75a] flex items-center justify-center shadow-[0_0_20px_rgba(3,199,90,0.3)]">
            <span className="material-symbols-outlined text-black font-black">rocket_launch</span>
          </div>
          <motion.h1
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="text-xl font-black tracking-tighter text-white italic"
          >
            전략 <span className="text-[#03c75a]">지휘실</span>
          </motion.h1>
        </div>

        {showGuide && (
          <div className="px-8 mb-4">
            <button
              onClick={handleCloseGuide}
              className="w-full py-2 bg-white/5 border border-white/10 rounded-xl text-[10px] font-black text-white/40 hover:text-white hover:bg-white/10 transition-all flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-xs">close</span>
              가이드 안내 끄기
            </button>
          </div>
        )}

        <nav className="flex-1 px-4 space-y-2 mt-4">
          <p className="px-6 mb-2 text-[10px] font-bold text-slate-600 uppercase tracking-widest">메인 컨트롤</p>
          {[
            { id: 'dashboard', label: '성과 전략 보고', icon: 'dashboard', premium: false, guide: '실시간 성과를 한눈에 파악' },
            { id: 'registration', label: '광고 속전속결', icon: 'ads_click', premium: false, guide: '1초 만에 네이버 연동 등록' },
            { id: 'keyword', label: '황금 키워드 발굴', icon: 'psychology', premium: true, guide: 'AI가 돈 되는 키워드 추천' },
            { id: 'report', label: '통합 자동 리포트', icon: 'analytics', premium: true, guide: '심층 분석 보고서 자동 생성' },
            { id: 'settings', label: 'API 환경설정', icon: 'settings', premium: false, guide: '네이버 API 연동 설정 구역' },
          ].map((item) => (
            <div key={item.id} className="relative group/menu">
              <button
                onClick={() => handleTabClick(item.id)}
                className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl transition-all duration-300 font-bold group relative ${activeTab === item.id && !isAdminMode
                  ? 'bg-[#03c75a]/10 text-[#03c75a]'
                  : 'text-slate-500 hover:text-white hover:bg-white/5'
                  }`}
              >
                <span className="material-symbols-outlined text-2xl">{item.icon}</span>
                <span className="text-sm">{item.label}</span>
                {item.premium && membership !== 'PREMIUM' && membership !== 'VVIP' && (
                  <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] rounded-2xl flex items-center justify-end px-6 z-10 pointer-events-none">
                    <span className="material-symbols-outlined text-amber-500 text-lg">lock</span>
                  </div>
                )}
                {activeTab === item.id && !isAdminMode && <div className="w-1.5 h-1.5 rounded-full bg-[#03c75a] ml-auto shadow-[0_0_10px_#03c75a]" />}
              </button>

              {/* 가이드 라벨 - 미니멀 화이트 */}
              {showGuide && (
                <motion.div
                  initial={{ opacity: 0, x: -5 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="absolute left-[95%] ml-4 top-1/2 -translate-y-1/2 text-white/60 text-[8px] font-bold whitespace-nowrap z-[100] pointer-events-none"
                >
                  <div className="flex items-center gap-2 drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]">
                    <span className="material-symbols-outlined text-[10px] animate-pulse">arrow_back</span>
                    {item.guide}
                  </div>
                </motion.div>
              )}
            </div>
          ))}

          {isAdmin && (
            <div className="mt-8 pt-8 border-t border-white/5">
              <p className="px-6 mb-4 text-[10px] font-bold text-[#03c75a]/50 uppercase tracking-widest">마스터 통제권</p>
              <button
                onClick={() => setIsAdminMode(!isAdminMode)}
                className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl transition-all duration-300 font-black ${isAdminMode
                  ? 'bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-500 border border-amber-500/20'
                  : 'text-slate-500 hover:text-amber-500/50 hover:bg-amber-500/5'
                  }`}
              >
                <span className="material-symbols-outlined text-2xl">{isAdminMode ? 'shield_person' : 'admin_panel_settings'}</span>
                <span className="text-sm">{isAdminMode ? '현장 모드 전환' : '관리자 본부 접속'}</span>
              </button>
            </div>
          )}
        </nav>

        <div className="p-6 mt-auto">
          <div className={`glass-panel p-4 rounded-2xl border transition-all ${membership !== 'FREE' ? 'bg-amber-500/10 border-amber-500/20' : 'bg-white/5 border-white/10'} mb-4`}>
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full p-[2px] ${membership === 'VVIP' ? 'bg-gradient-to-tr from-rose-500 to-pink-500 shadow-[0_0_15px_rgba(244,63,94,0.4)]' : membership === 'PREMIUM' ? 'bg-gradient-to-tr from-amber-500 to-orange-400' : 'bg-gradient-to-tr from-[#03c75a] to-emerald-400'}`}>
                <div className="w-full h-full rounded-full bg-[#0b0e0f] flex items-center justify-center overflow-hidden">
                  <img src={`https://api.dicebear.com/7.x/pixel-art/svg?seed=${userName}`} alt="profile" />
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-black text-white truncate">{userName}님</p>
                  {membership === 'PREMIUM' && (
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-[8px] text-black font-black uppercase">GOLD</span>
                  )}
                </div>
                <p className="text-[10px] font-bold text-slate-500">{isAdmin ? '최고 통제관' : membership === 'PREMIUM' ? '특급 전략가' : '신입 관측병'}</p>
              </div>
            </div>
          </div>
          <button
            onClick={() => { setIsAuthenticated(false); setIsAdmin(false); setIsAdminMode(false); }}
            className="w-full p-4 rounded-xl bg-white/5 border border-white/5 text-slate-500 text-xs font-bold hover:bg-rose-500/10 hover:text-rose-400 hover:border-rose-500/20 transition-all flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-lg">logout</span>
            작전 종료(로그아웃)
          </button>
        </div>
      </aside>

      {/* 메인 콘텐츠 영역 */}
      <main className="flex-1 lg:ml-72 bg-[#0b0e0f] min-h-screen">
        {/* 상단 헤더 */}
        <header className="h-24 px-6 lg:px-10 flex items-center justify-between sticky top-0 bg-[#0b0e0f]/80 backdrop-blur-xl z-40 border-b border-white/5">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="lg:hidden p-2 text-white/60 hover:text-white"
            >
              <span className="material-symbols-outlined">{isMobileMenuOpen ? 'close' : 'menu'}</span>
            </button>
            <div>
              <h2 className="text-xl lg:text-2xl font-black text-white tracking-tight italic">
                {isAdminMode ? '관리자 본부' :
                  activeTab === 'dashboard' ? '성과 전략 지휘실' :
                    activeTab === 'registration' ? '광고 속전속결 등록' :
                      activeTab === 'keyword' ? '황금 키워드 전략 연구소' :
                        activeTab === 'report' ? '데이터 융합 분석 리포트' :
                          activeTab === 'settings' ? 'API 보안 설정창' : '특수 작전 구역'}
              </h2>
              <div className="flex items-center gap-2 mt-1">
                <div className={`w-1.5 h-1.5 rounded-full animate-pulse ${isAdminMode ? 'bg-amber-500' : 'bg-[#03c75a]'}`} />
                <p className="text-[10px] font-bold text-slate-500 tracking-widest uppercase">
                  SYSTEM: <span className={isAdminMode ? 'text-amber-500' : 'text-[#03c75a]'}>{isAdminMode ? 'MASTER CONTROL ACTIVE' : 'OPTIMIZED ENGINE READY'}</span>
                </p>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-6">
            <div className="hidden sm:flex glass-panel px-6 py-4 items-center gap-6 bg-white/[0.03]">

              <div className="text-right">
                <p className="text-[10px] font-bold text-slate-600 uppercase tracking-tighter">오늘 총 매출</p>
                <p className="text-2xl font-black text-white italic tracking-tighter">
                  {userId && localStorage.getItem(`naver_ad_api_keys_${userId}`)
                    ? `₩${(localStorage.getItem(`real_total_sales_today_${userId}`) || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`
                    : '전략 대기중'}
                </p>
              </div>
              <div className="w-[1px] h-8 bg-white/10"></div>
              <div className="text-right">
                <p className="text-[10px] font-bold text-slate-600 uppercase tracking-tighter">계정 등급</p>
                <p className={`text-sm font-black italic tracking-tighter ${membership === 'VVIP' ? 'text-rose-500' : membership === 'PREMIUM' ? 'text-amber-500' : 'text-[#03c75a]'}`}>
                  {membership === 'VVIP' ? 'SUPREME COMMANDER' : membership === 'PREMIUM' ? 'PREMIUM WARRIOR' : 'FREE ANALYST'}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* 동적 섹션 렌더링 */}
        <div className="p-10 container mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={isAdminMode ? 'admin' : activeTab}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.4, ease: "circOut" }}
            >
              {isAdminMode ? (
                <AdminPanel userId={userId} />
              ) : (
                <>
                  {activeTab === 'dashboard' && <Dashboard userId={userId} />}
                  {activeTab === 'registration' && <AdRegistration userId={userId} />}
                  {activeTab === 'keyword' && <KeywordAnalyzer userId={userId} />}
                  {activeTab === 'report' && <Report isPremium={membership === 'PREMIUM' || membership === 'VVIP'} userId={userId} />}
                  {activeTab === 'settings' && <Settings userId={userId} />}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
};

export default App;
