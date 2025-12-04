
import React from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, AreaChart, Area } from 'recharts';

interface Props {
  onClose: () => void;
  stats: {
    apiCalls: number;
    inputTokens: number;
    outputTokens: number;
    uptime: number;
    fps: number;
  };
}

const AdminPanel: React.FC<Props> = ({ onClose, stats }) => {
  // Pricing: Gemini 1.5 Flash (Approximate)
  // Input: $0.075 per 1M tokens
  // Output: $0.30 per 1M tokens
  const costInput = (stats.inputTokens / 1_000_000) * 0.075;
  const costOutput = (stats.outputTokens / 1_000_000) * 0.30;
  const totalCost = costInput + costOutput;

  // Mock data for the charts since we don't have historical arrays for everything
  const performanceData = Array(20).fill(0).map((_, i) => ({
    time: i,
    cpu: 20 + Math.random() * 15,
    mem: 40 + Math.random() * 5
  }));

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-10 animate-in fade-in duration-200">
      <div className="w-full max-w-5xl h-[80vh] bg-[#050a0f] border border-cyan-900/50 shadow-[0_0_50px_rgba(0,255,255,0.1)] flex flex-col relative overflow-hidden">
        
        {/* Decorative Grid */}
        <div className="absolute inset-0 pointer-events-none opacity-10" 
             style={{ backgroundImage: 'linear-gradient(rgba(0,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(0,255,255,0.1) 1px, transparent 1px)', backgroundSize: '40px 40px' }}>
        </div>

        {/* Header */}
        <div className="bg-cyan-950/20 border-b border-cyan-900/50 p-6 flex justify-between items-center z-10">
            <div>
                <h2 className="text-2xl text-cyan-400 font-bold tracking-[0.2em]">ADMINISTRATOR CONSOLE</h2>
                <div className="text-[10px] text-cyan-600 uppercase tracking-widest">System Monitor // Resource Allocation</div>
            </div>
            <button onClick={onClose} className="px-6 py-2 border border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/20 hover:text-white transition-colors text-xs font-bold tracking-widest uppercase">
                Close Connection
            </button>
        </div>

        {/* Content Grid */}
        <div className="flex-1 p-8 grid grid-cols-3 gap-8 overflow-y-auto z-10 custom-scrollbar">
            
            {/* Cost Module */}
            <div className="col-span-1 bg-black/40 border border-cyan-900/30 p-6 flex flex-col gap-4">
                <div className="text-xs text-cyan-600 font-bold border-b border-cyan-900/30 pb-2 mb-2">OPERATIONAL COSTS (EST.)</div>
                
                <div className="flex items-baseline justify-between">
                    <span className="text-slate-400 text-xs">TOTAL SPEND</span>
                    <span className="text-3xl text-cyan-400 font-mono">${totalCost.toFixed(6)}</span>
                </div>
                
                <div className="space-y-2 mt-4">
                    <div className="flex justify-between text-[10px] text-slate-500">
                        <span>API CALLS</span>
                        <span className="text-cyan-200">{stats.apiCalls}</span>
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-500">
                        <span>INPUT TOKENS</span>
                        <span className="text-cyan-200">{stats.inputTokens.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-500">
                        <span>OUTPUT TOKENS</span>
                        <span className="text-cyan-200">{stats.outputTokens.toLocaleString()}</span>
                    </div>
                    <div className="w-full h-px bg-cyan-900/30 my-2"></div>
                    <div className="text-[9px] text-slate-600 italic">
                        *Based on Gemini 1.5 Flash Pricing<br/>
                        $0.075 / 1M Input <br/>
                        $0.300 / 1M Output
                    </div>
                </div>
            </div>

            {/* Performance Chart */}
            <div className="col-span-2 bg-black/40 border border-cyan-900/30 p-6 flex flex-col">
                <div className="text-xs text-cyan-600 font-bold border-b border-cyan-900/30 pb-2 mb-4">COMPUTE LOAD ANALYTICS</div>
                <div className="flex-1 min-h-[200px]">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={performanceData}>
                            <defs>
                                <linearGradient id="colorCpu" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3}/>
                                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                            <XAxis dataKey="time" hide />
                            <YAxis stroke="#475569" fontSize={10} tickFormatter={(v) => `${v}%`} domain={[0, 100]} />
                            <Tooltip 
                                contentStyle={{ backgroundColor: '#000', border: '1px solid #083344' }}
                                itemStyle={{ color: '#22d3ee', fontSize: '10px' }}
                            />
                            <Area type="monotone" dataKey="cpu" stroke="#06b6d4" fillOpacity={1} fill="url(#colorCpu)" strokeWidth={2} />
                            <Area type="monotone" dataKey="mem" stroke="#3b82f6" fill="none" strokeWidth={2} strokeDasharray="5 5" />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
                <div className="flex gap-6 mt-4 justify-end">
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 bg-cyan-500"></div>
                        <span className="text-[10px] text-slate-400">SIMULATION LOAD</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 bg-blue-500 opacity-50"></div>
                        <span className="text-[10px] text-slate-400">MEMORY ALLOC</span>
                    </div>
                </div>
            </div>

            {/* System Status */}
            <div className="col-span-1 bg-black/40 border border-cyan-900/30 p-6">
                <div className="text-xs text-cyan-600 font-bold border-b border-cyan-900/30 pb-2 mb-4">SYSTEM HEALTH</div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="bg-cyan-950/10 p-3 border border-cyan-900/20 text-center">
                        <div className="text-[9px] text-cyan-700 mb-1">CURRENT FPS</div>
                        <div className="text-xl text-cyan-400 font-mono font-bold">{stats.fps}</div>
                    </div>
                    <div className="bg-cyan-950/10 p-3 border border-cyan-900/20 text-center">
                        <div className="text-[9px] text-cyan-700 mb-1">UPTIME</div>
                        <div className="text-xl text-cyan-400 font-mono font-bold">{Math.floor(stats.uptime)}s</div>
                    </div>
                    <div className="col-span-2 bg-cyan-950/10 p-3 border border-cyan-900/20">
                         <div className="text-[9px] text-cyan-700 mb-1">API STATUS</div>
                         <div className="flex items-center gap-2">
                             <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                             <span className="text-xs text-green-400">GEMINI 1.5 FLASH: OPERATIONAL</span>
                         </div>
                    </div>
                </div>
            </div>

            {/* Logs Preview */}
            <div className="col-span-2 bg-black/40 border border-cyan-900/30 p-6 flex flex-col">
                 <div className="text-xs text-cyan-600 font-bold border-b border-cyan-900/30 pb-2 mb-2">SECURITY AUDIT LOGS</div>
                 <div className="flex-1 font-mono text-[10px] text-slate-500 space-y-1 overflow-hidden">
                     <div className="text-cyan-900/50">> ROOT ACCESS GRANTED</div>
                     <div className="text-cyan-900/50">> MONITORING SERVICES STARTED</div>
                     <div className="text-cyan-900/50">> BILLING ADAPTER CONNECTED</div>
                     <div>> API LATENCY: 45ms</div>
                     <div>> NEURAL NET WEIGHTS UPDATED: {stats.apiCalls} TIMES</div>
                     <div className="animate-pulse">> WAITING FOR INPUT...</div>
                 </div>
            </div>

        </div>

        {/* Footer */}
        <div className="bg-black/80 p-2 text-center border-t border-cyan-900/50">
            <div className="text-[9px] text-cyan-900">SECURE CONNECTION // ENCRYPTED // GOOGLE CLOUD PLATFORM</div>
        </div>

      </div>
    </div>
  );
};

export default AdminPanel;
