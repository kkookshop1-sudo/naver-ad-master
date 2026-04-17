import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { User, Lock, ArrowRight, ShieldCheck, Zap } from 'lucide-react';

interface AuthProps {
    onLogin: (id: string, pw: string) => void;
}

const Auth: React.FC<AuthProps> = ({ onLogin }) => {
    const [isLogin, setIsLogin] = useState(true);
    const [userId, setUserId] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState(false);

    const handleAuth = (e: React.FormEvent) => {
        e.preventDefault();
        if (isLogin) {
            if (userId && password) {
                onLogin(userId, password);
            } else {
                setError(true);
                setTimeout(() => setError(false), 2000);
            }
        } else {
            // 회원가입 완료 및 즉시 입장 처리
            const newUser = {
                id: userId,
                email: email,
                password: password, // 실서비스라면 해싱이 필요하겠지만, 여기서는 목업 데이터로 사용
                level: 'FREE',
                joined: new Date().toISOString().split('T')[0],
                lastVisit: '방금 전'
            };

            // 로컬 스토리지에 유저 리스트 저장 (JSON 형태)
            const existingUsers = JSON.parse(localStorage.getItem('registered_users') || '[]');
            const userExists = existingUsers.find((u: any) => u.id === userId);

            if (userExists) {
                alert('이미 존재하는 지휘관 ID입니다. 다른 ID를 선택해 주십시오.');
                return;
            }

            existingUsers.push(newUser);
            localStorage.setItem('registered_users', JSON.stringify(existingUsers));

            alert(`축하드립니다, ${userId} 요원님! 🚀\n부대 창설이 완료되었습니다. 즉시 작전에 투입됩니다!`);
            onLogin(userId, password); // 즉시 로그인 처리
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-6 relative overflow-hidden bg-[#0b0e0f]">
            {/* Background Decor */}
            <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-[#03c75a]/10 rounded-full blur-[120px] animate-pulse" />
            <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-500/10 rounded-full blur-[120px]" />

            <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="w-full max-w-[440px] z-10"
            >
                <div className="flex flex-col items-center mb-10">
                    <div className="group relative">
                        <div className="absolute inset-0 bg-primary blur-2xl opacity-20 group-hover:opacity-40 transition-opacity"></div>
                        <div className="w-20 h-20 bg-gradient-to-br from-[#03c75a] to-emerald-700 rounded-3xl flex items-center justify-center shadow-2xl relative z-10 border border-white/10 group-hover:scale-110 transition-transform duration-500">
                            <Zap size={40} className="text-black fill-black" />
                        </div>
                    </div>
                    <div className="mt-8 text-center">
                        <h1 className="text-4xl font-black text-white tracking-tighter mb-2 italic">
                            STRATEGY <span className="text-[#03c75a]">ROOM</span>
                        </h1>
                        <p className="text-slate-500 text-xs font-bold uppercase tracking-[0.3em] ml-1">
                            {isLogin ? 'Naver Ad Master Engine' : 'Elite Commander Registration'}
                        </p>
                    </div>
                </div>

                <div className={`glass-panel p-10 bg-white/5 border-2 transition-all duration-300 ${error ? 'border-rose-500/50 shake' : userId === 'wangyss' ? 'border-[#03c75a]/30' : 'border-white/5'}`}>
                    <form onSubmit={handleAuth} className="space-y-5">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Access ID</label>
                            <div className="relative group">
                                <input
                                    type="text"
                                    required
                                    placeholder="아이디를 입력하세요"
                                    className="w-full h-14 bg-white/5 border border-white/5 rounded-2xl px-12 text-sm font-bold text-white focus:outline-none focus:border-primary/50 transition-all placeholder:text-white/10"
                                    value={userId}
                                    onChange={(e) => setUserId(e.target.value)}
                                />
                                <User size={18} className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${userId === 'wangyss' ? 'text-primary' : 'text-slate-600'}`} />
                            </div>
                        </div>

                        {!isLogin && (
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Email Address</label>
                                <div className="relative group">
                                    <input
                                        type="email"
                                        required
                                        placeholder="master@example.com"
                                        className="w-full h-14 bg-white/5 border border-white/5 rounded-2xl px-12 text-sm font-bold text-white focus:outline-none focus:border-primary/50 transition-all placeholder:text-white/10"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                    />
                                    <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-600">mail</span>
                                </div>
                            </div>
                        )}

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Security Code</label>
                            <div className="relative group">
                                <input
                                    type="password"
                                    required
                                    placeholder="••••••••"
                                    className="w-full h-14 bg-white/5 border border-white/5 rounded-2xl px-12 text-sm font-bold text-white focus:outline-none focus:border-primary/50 transition-all placeholder:text-white/10"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                />
                                <Lock size={18} className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${password === '88fkdlxm' ? 'text-primary' : 'text-slate-600'}`} />
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="w-full h-16 bg-[#03c75a] text-black font-black rounded-2xl flex items-center justify-center gap-3 shadow-[0_0_20px_rgba(3,199,90,0.3)] hover:scale-[1.02] active:scale-95 transition-all text-sm mt-4"
                        >
                            {isLogin ? '전략실 입장하기' : '지휘관 등록 및 즉시 입장'}
                            <ArrowRight size={20} />
                        </button>
                    </form>

                    <div className="mt-8 pt-8 border-t border-white/5 flex flex-col items-center gap-6">
                        <button
                            onClick={() => setIsLogin(!isLogin)}
                            className="text-xs text-slate-400 hover:text-primary transition-colors font-bold flex items-center gap-2"
                        >
                            {isLogin ? '아직 사원이 아니신가요? 신규 지휘관 등록' : '이미 요원이신가요? 로그인'}
                            <span className="material-symbols-outlined text-xs">open_in_new</span>
                        </button>

                        <div className="flex items-center gap-2 text-[10px] text-slate-600 font-bold uppercase tracking-widest">
                            <ShieldCheck size={14} className="text-primary" />
                            Security Protocol Level 4 Active
                        </div>
                    </div>
                </div>

                {error && (
                    <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="text-center mt-6 text-rose-500 text-[10px] font-black uppercase tracking-widest"
                    >
                        Access Denied: Please check your credentials
                    </motion.p>
                )}
            </motion.div>
        </div>
    );
};

export default Auth;
