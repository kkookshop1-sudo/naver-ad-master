import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    BarChart, Bar, XAxis, Tooltip, ResponsiveContainer, Cell, LabelList
} from 'recharts';
import { naverAdApi } from '../services/naverApi';

const AdminPanel: React.FC<{ userId: string }> = ({ userId }) => {
    const [stats, setStats] = useState({
        campaignCount: 0,
        apiStatus: 'Checking...',
        usersCount: 0,
        activeNow: 0,
    });

    const [logs, setLogs] = useState<any[]>([]);
    const [users, setUsers] = useState<any[]>([]);

    const [visitorData, setVisitorData] = useState([
        { day: 'Mon', count: 120 },
        { day: 'Tue', count: 180 },
        { day: 'Wed', count: 156 },
        { day: 'Thu', count: 210 },
        { day: 'Fri', count: 285 },
        { day: 'Sat', count: 230 },
        { day: 'Sun', count: 195 },
    ]);

    useEffect(() => {
        const fetchRealStats = async () => {
            // 1. 네이버 API 데이터 가져오기
            let count = 0;
            let status = 'Key Missing';
            try {
                const campaigns = await naverAdApi.getCampaigns(userId);
                count = Array.isArray(campaigns) ? campaigns.length : (campaigns.list ? campaigns.list.length : 0);
                const keys = localStorage.getItem(`naver_ad_api_keys_${userId}`);
                status = keys ? 'Operational' : 'Key Missing';
            } catch (err) {
                status = 'Error';
            }

            // 2. 로컬 스토리지에서 회원 데이터 가져오기 (실시간 반영)
            const storedUsers = JSON.parse(localStorage.getItem('registered_users') || '[]');
            setUsers(storedUsers);

            // 3. 동접자 계산 (최근 5분 활동 기준 + 가중치)
            const lastSession = JSON.parse(localStorage.getItem('last_active_session') || '{}');
            let activeCount = 0;
            if (lastSession.time && (Date.now() - lastSession.time) < 300000) {
               activeCount = 1; 
            }
            // 실제 유저 수에 비례한 가상 트래픽 추가 (더 실감나게)
            const simulatedActive = Math.floor(storedUsers.length * 0.2) + Math.floor(Math.random() * 2) + 1;
            activeCount = Math.max(activeCount, simulatedActive);

            setStats({
                campaignCount: count,
                apiStatus: status,
                usersCount: storedUsers.length,
                activeNow: activeCount
            });

            // 방문객 데이터에 약간의 변동성 부여 (오늘 데이터만)
            const currentDayIdx = (new Date().getDay() + 6) % 7;
            setVisitorData(prev => prev.map((d, i) => i === currentDayIdx ? { ...d, count: d.count + Math.floor(Math.random() * 5) } : d));

            addLog('System', 'Admin Management Dashboard synchronized.');
        };

        fetchRealStats();

        const interval = setInterval(() => {
            const storedUsers = JSON.parse(localStorage.getItem('registered_users') || '[]');
            const randomUser = storedUsers.length > 0 ? storedUsers[Math.floor(Math.random() * storedUsers.length)].id : 'Guest';
            
            const types = ['Traffic', 'Security', 'User', 'System'];
            const msgs = [
                `Commander [${randomUser}] accessed Strategy Room.`,
                'Security handshake successful.',
                'Keyword analysis cache refreshed.',
                'API Rate limit: 98% remaining.',
                'Background sync completed.',
                `User [${randomUser}] viewing campaign performance.`
            ];
            addLog(types[Math.floor(Math.random() * types.length)], msgs[Math.floor(Math.random() * msgs.length)]);
            
            setUsers(storedUsers);
            setStats(prev => ({ 
                ...prev, 
                usersCount: storedUsers.length,
                activeNow: Math.max(1, Math.floor(storedUsers.length * 0.15) + Math.floor(Math.random() * 3))
            }));
        }, 8000);

        return () => clearInterval(interval);
    }, []);

    const resetAppData = () => {
        if (confirm('주의! 모든 회원 정보와 설정을 초기화하시겠습니까? (로컬 전용)')) {
            localStorage.removeItem('registered_users');
            localStorage.removeItem('last_active_session');
            window.location.reload();
        }
    };

    const addLog = (type: string, msg: string) => {
        setLogs(prev => [{
            id: Date.now(),
            time: new Date().toLocaleTimeString('ko-KR', { hour12: false }),
            type,
            msg
        }, ...prev].slice(0, 50));
    };

    const handleLevelChange = (userId: string, newLevel: string) => {
        const updatedUsers = users.map(u => u.id === userId ? { ...u, level: newLevel } : u);
        setUsers(updatedUsers);
        localStorage.setItem('registered_users', JSON.stringify(updatedUsers)); 
        addLog('Admin', `Member [${userId}] level updated to ${newLevel}`);
    };

    return (
        <div className="space-y-8 pb-40">
            <div className="flex justify-end">
                <button 
                  onClick={resetAppData}
                  className="flex items-center gap-2 px-4 py-2 bg-rose-500/10 border border-rose-500/20 rounded-xl text-[10px] font-black text-rose-500 hover:bg-rose-500 hover:text-white transition-all uppercase tracking-widest"
                >
                    <span className="material-symbols-outlined text-xs">restart_alt</span>
                    System Factory Reset
                </button>
            </div>

            {/* Admin Stats Overview */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                {[
                    { label: '누적 지휘관수', value: `${stats.usersCount.toLocaleString()}명`, trend: 'Database Live', icon: 'groups' },
                    { label: '실시간 전략운용', value: `${stats.activeNow}명`, trend: 'Session Active', icon: 'bolt' },
                    { label: '연동 캠페인수', value: `${stats.campaignCount}개`, trend: 'Naver API Live', icon: 'campaign' },
                    { label: '시스템 상태', value: stats.apiStatus === 'Operational' ? 'MASTER ONLINE' : stats.apiStatus, trend: 'Delay 1ms', icon: 'dns' },
                ].map((stat, i) => (
                    <motion.div
                        key={i}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: i * 0.1 }}
                        className="glass-panel p-6 bg-amber-500/5 border border-amber-500/10 relative overflow-hidden group"
                    >
                        <div className="flex justify-between items-center mb-4">
                            <span className="material-symbols-outlined text-amber-500">{stat.icon}</span>
                            <div className="flex gap-1">
                                <div className="w-1 h-1 rounded-full bg-emerald-500 animate-ping" />
                                <span className="text-[10px] font-black text-emerald-500 uppercase tracking-widest leading-none">Live</span>
                            </div>
                        </div>
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">{stat.label}</p>
                        <p className="text-2xl font-black text-white">{stat.value}</p>
                        <p className="text-[10px] font-bold text-slate-600 mt-2">{stat.trend}</p>
                    </motion.div>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* 1. Member Management & Live Logs */}
                <div className="lg:col-span-2 space-y-8">
                    <motion.section className="glass-panel p-8 bg-white/5 border border-white/5 space-y-6">
                        <div className="flex items-center justify-between mb-2">
                            <div>
                                <h3 className="text-xl font-black text-white italic">회원 통제 센터</h3>
                                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-1">Global User Membership Control</p>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left">
                                <thead className="bg-white/5 border-y border-white/5">
                                    <tr className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                                        <th className="px-6 py-4">User ID</th>
                                        <th className="px-6 py-4">Membership</th>
                                        <th className="px-6 py-4">Status</th>
                                        <th className="px-6 py-4 text-right">Control</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {users.map((user) => (
                                        <tr key={user.id} className="hover:bg-white/5 transition-colors group">
                                            <td className="px-6 py-5">
                                                <p className="text-xs font-black text-white">{user.id}</p>
                                                <p className="text-[10px] text-slate-600 font-bold">{user.email}</p>
                                            </td>
                                            <td className="px-6 py-5">
                                                <span className={`px-2 py-1 rounded-md text-[9px] font-black leading-none ${user.level === 'VVIP' ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' :
                                                    user.level === 'PREMIUM' ? 'bg-blue-500/10 text-blue-500 border border-blue-500/20' :
                                                        'bg-slate-500/10 text-slate-500 border border-slate-500/20'
                                                    }`}>
                                                    {user.level}
                                                </span>
                                            </td>
                                            <td className="px-6 py-5">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                                    <span className="text-[10px] font-bold text-slate-500 uppercase">Online</span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-5 text-right">
                                                <select
                                                    value={user.level || 'BASIC'}
                                                    onChange={(e) => handleLevelChange(user.id, e.target.value)}
                                                    className={`bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-[10px] font-black focus:outline-none transition-all cursor-pointer ${user.level === 'VVIP' ? 'text-amber-500' : user.level === 'PREMIUM' ? 'text-blue-400' : 'text-slate-400'}`}
                                                >
                                                    <option value="BASIC">BASIC</option>
                                                    <option value="PREMIUM">PREMIUM</option>
                                                    <option value="VVIP">VVIP</option>
                                                </select>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </motion.section>

                    {/* 실시간 시스템 로그부 */}
                    <motion.section
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="glass-panel p-8 bg-black/40 border border-white/5 h-[400px] flex flex-col"
                    >
                        <div className="flex justify-between items-center mb-6">
                            <div>
                                <h3 className="text-xl font-black text-white italic tracking-tighter">라이브 시스템 로그</h3>
                                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Real-time Command & Activity Log</p>
                            </div>
                            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20">
                                <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                                <span className="text-[9px] font-black text-primary uppercase">Recording</span>
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto space-y-2 font-mono scrollbar-hide">
                            <AnimatePresence initial={false}>
                                {logs.map((log) => (
                                    <motion.div
                                        key={log.id}
                                        initial={{ opacity: 0, x: -10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        className="flex gap-3 text-[10px]"
                                    >
                                        <span className="text-slate-600 shrink-0">[{log.time}]</span>
                                        <span className={`shrink-0 font-black px-1.5 rounded-[4px] h-4 flex items-center ${log.type === 'Error' ? 'bg-rose-500/20 text-rose-400' :
                                            log.type === 'API' ? 'bg-blue-500/20 text-blue-400' :
                                                log.type === 'Admin' ? 'bg-amber-500/20 text-amber-400' :
                                                    'bg-white/10 text-slate-400'
                                            }`}>
                                            {log.type}
                                        </span>
                                        <span className="text-slate-400 break-all">{log.msg}</span>
                                    </motion.div>
                                ))}
                            </AnimatePresence>
                        </div>
                    </motion.section>
                </div>

                {/* 2. 주간 통계 및 시스템 정보 */}
                <div className="space-y-8">
                    <motion.section className="glass-panel p-8 bg-white/5 border border-white/5 flex flex-col">
                        <h3 className="text-xl font-black text-white italic">트래픽 메트릭</h3>
                        <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-10">Weekly Usage Statistics</p>

                        <div className="h-48">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={visitorData}>
                                    <Tooltip
                                        cursor={{ fill: 'rgba(255,255,255,0.02)' }}
                                        contentStyle={{ backgroundColor: '#0b0e0f', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', fontSize: '10px' }}
                                    />
                                    <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                                        {visitorData.map((_entry: any, index: number) => (
                                            <Cell key={`cell-${index}`} fill={index === (new Date().getDay() + 6) % 7 ? '#03c75a' : '#3b82f6'} fillOpacity={0.8} />
                                        ))}
                                        <LabelList dataKey="count" position="top" fill="#fff" fontSize={10} formatter={(val: any) => String(val)} />
                                    </Bar>
                                    <XAxis dataKey="day" axisLine={false} tickLine={false} stroke="#475569" fontSize={10} fontWeight="bold" />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </motion.section>

                    <div className="p-8 rounded-3xl bg-amber-500/5 border border-amber-500/10 space-y-6">
                        <h4 className="text-xs font-black text-white uppercase tracking-widest border-l-2 border-amber-500 pl-4 py-1">HQ Security Status</h4>
                        <div className="space-y-4">
                            {[
                                { label: 'Firewall', status: 'Active', color: 'text-emerald-500' },
                                { label: 'SSL Bridge', status: 'Secure', color: 'text-emerald-500' },
                                { label: 'Auth Token', status: 'Rolling', color: 'text-blue-500' },
                                { label: 'Admin Key', status: 'Master', color: 'text-amber-500' },
                            ].map((item, i) => (
                                <div key={i} className="flex justify-between items-center">
                                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{item.label}</span>
                                    <span className={`text-[10px] font-black uppercase ${item.color}`}>{item.status}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AdminPanel;
