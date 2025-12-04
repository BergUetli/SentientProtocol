
import React, { useEffect, useRef } from 'react';
import { WorldState } from '../types';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

interface Props {
  currentSim: WorldState;
  history: { episode: number; saved: number; casualties: number; score: number }[];
  generation: number;
}

const Dashboard: React.FC<Props> = ({ currentSim, history, generation }) => {
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logRef.current) {
        logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [currentSim.logs]);

  return (
    <div className="flex flex-col gap-4 h-full font-mono text-xs text-slate-300">
      
      {/* HEADER STATS */}
      <div className="bg-black border-l-2 border-red-600 p-4 shadow-[0_0_15px_rgba(200,0,0,0.1)]">
        <div className="text-[10px] text-red-500 font-bold tracking-[0.2em] mb-2">HIVE STATUS // LIVE</div>
        <div className="flex justify-between items-end">
            <div>
                <div className="text-[9px] text-slate-500 uppercase">Casualties</div>
                <div className="text-2xl text-red-500 font-bold">{currentSim.casualties}</div>
            </div>
            <div className="text-right">
                <div className="text-[9px] text-slate-500 uppercase">Evacuated</div>
                <div className="text-2xl text-blue-500 font-bold">{currentSim.livesSaved}</div>
            </div>
        </div>
      </div>

      {/* COMMAND CONSOLE */}
      <div className="flex-1 bg-black border border-red-900/40 p-1 flex flex-col min-h-[150px]">
          <div className="text-[9px] bg-red-950/20 text-red-400 px-2 py-1 mb-1 border-b border-red-900/20 flex justify-between">
              <span>HIVE COMMAND LOG</span>
              <span className="animate-pulse">● REC</span>
          </div>
          <div ref={logRef} className="flex-1 overflow-y-auto font-mono text-[10px] p-2 space-y-1 custom-scrollbar">
              {currentSim.logs.map((log, i) => (
                  <div key={i} className="text-red-300/80 border-l border-red-900/30 pl-2 leading-tight">
                      {log}
                  </div>
              ))}
              <div className="animate-pulse text-red-500/50">_</div>
          </div>
      </div>

      {/* SENSOR MATRIX (Visual Rep of Neural Inputs) */}
      <div className="border border-slate-800 p-2 bg-slate-900/20">
          <div className="text-[9px] text-slate-500 mb-1 tracking-wider">SENSOR FUSION MATRIX</div>
          <div className="grid grid-cols-3 gap-1">
              {currentSim.rooms.map(r => {
                  const s_audio = currentSim.sensors.find(s => s.id === `s_audio_${r.id}`)?.lastReading || 0;
                  const isLocked = currentSim.doors.find(d => d.roomId === r.id)?.isLocked;
                  return (
                      <div key={r.id} className="bg-black border border-slate-800 p-1 flex items-center justify-between">
                          <span className="text-[8px] text-slate-400">{r.name.split(' ')[1] || r.name.substring(0,3)}</span>
                          <div className="flex gap-1">
                              <div className={`w-1 h-3 ${s_audio > 0.1 ? 'bg-orange-500' : 'bg-slate-800'}`}></div>
                              <div className={`w-1 h-3 ${isLocked ? 'bg-red-500' : 'bg-green-900'}`}></div>
                          </div>
                      </div>
                  )
              })}
          </div>
      </div>

      {/* CHART */}
      <div className="h-32 bg-black border border-slate-800 p-1">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history}>
              <Line type="step" dataKey="saved" stroke="#4ade80" strokeWidth={2} dot={false} />
              <Line type="step" dataKey="casualties" stroke="#f87171" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
      </div>

    </div>
  );
};

export default Dashboard;
