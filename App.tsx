import React, { useState, useEffect, useRef, useCallback } from 'react';
import SchoolMap from './components/SchoolMap';
import Dashboard from './components/Dashboard';
import AdminPanel from './components/AdminPanel';
import { createInitialWorld, updateWorld, WORLD_WIDTH, WORLD_HEIGHT } from './engine/engine';
import { WorldState, SimulationConfig, AgentType, AgentState } from './types';
import { SimpleBrain } from './utils/brain';
import { GoogleGenAI } from "@google/genai";

const RESULT_DISPLAY_TIME = 4000; // ms to show result before restart

// --- SENSOR FUSION INPUT ENCODING ---
const normalizeState = (world: WorldState): number[] => {
  const inputs: number[] = [];

  // 1. GLOBAL THREAT (2 inputs)
  const attacker = world.agents.find(a => a.type === AgentType.ATTACKER);
  const revealed = attacker?.isRevealed ? 1 : 0;
  if (attacker && revealed) {
      inputs.push(attacker.position.x / WORLD_WIDTH);
      inputs.push(attacker.position.y / WORLD_HEIGHT);
  } else {
      inputs.push(0, 0);
  }

  // 2. ROOM ZONES (6 Rooms * 4 Features = 24 inputs)
  world.rooms.forEach(room => {
      const count = world.agents.filter(a => a.roomId === room.id && a.type === AgentType.INNOCENT && a.state === AgentState.ALIVE).length;
      const density = Math.min(count / 10, 1); 
      const motionSensor = world.sensors.find(s => s.type === 'MOTION' && s.id.includes(room.id));
      const motion = motionSensor ? motionSensor.lastReading : 0;
      const audioSensor = world.sensors.find(s => s.type === 'AUDIO' && s.id.includes(room.id));
      const sound = audioSensor ? audioSensor.lastReading : 0;
      const door = world.doors.find(d => d.roomId === room.id);
      const locked = door?.isLocked ? 1 : 0;
      inputs.push(density, motion, sound, locked);
  });

  // 3. HALLWAY / GLOBAL (4 Inputs)
  const hallCams = world.sensors.filter(s => s.type === 'CAMERA');
  const hallActivity = hallCams.reduce((sum, s) => sum + s.lastReading, 0) / (hallCams.length || 1);
  const panic = world.casualties / (world.agents.length || 1);
  inputs.push(hallActivity, panic);

  while(inputs.length < 50) inputs.push(0);
  return inputs.slice(0, 50);
};

const App: React.FC = () => {
  const [config, setConfig] = useState<SimulationConfig>({
    populationSize: 40,
    attackerStartLocation: 'OUTSIDE',
    sensorDensity: 'MEDIUM',
    autoRestart: true
  });

  const [world, setWorld] = useState<WorldState | null>(null);
  const [history, setHistory] = useState<{ episode: number; saved: number; casualties: number; score: number }[]>([]);
  const [generation, setGeneration] = useState(1);
  const [isRunning, setIsRunning] = useState(false);
  const [simSpeed, setSimSpeed] = useState(1);
  const [lastSummary, setLastSummary] = useState<string>("AWAITING DATA...");
  const [showEndScreen, setShowEndScreen] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);

  // Admin Stats State
  const [apiStats, setApiStats] = useState({
      apiCalls: 0,
      inputTokens: 0,
      outputTokens: 0,
      uptime: 0,
      fps: 30
  });

  const brainRef = useRef<SimpleBrain>(new SimpleBrain(50, 8)); 
  const worldRef = useRef<WorldState | null>(null);
  const lastTickTimeRef = useRef<number>(0);
  const animationFrameIdRef = useRef<number>(0);
  const resultTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startTimeRef = useRef<number>(Date.now());

  const initSim = useCallback(() => {
    const initialWorld = createInitialWorld(config);
    worldRef.current = initialWorld;
    setWorld(initialWorld);
    setShowEndScreen(false);
  }, [config]);

  useEffect(() => {
    if (!worldRef.current) initSim();
  }, [initSim]);

  // Update Uptime
  useEffect(() => {
      const interval = setInterval(() => {
          setApiStats(prev => ({ ...prev, uptime: (Date.now() - startTimeRef.current) / 1000 }));
      }, 1000);
      return () => clearInterval(interval);
  }, []);

  const generateMissionSummary = async (finalWorld: WorldState) => {
      if (!process.env.API_KEY) return;
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const logs = finalWorld.logs.slice(-15).join('\n'); // Last 15 actions
      const prompt = `
          Report as 'Red Queen' AI. Brief.
          Mission Outcome: ${finalWorld.outcomeText}
          Stats: ${finalWorld.livesSaved} Saved, ${finalWorld.casualties} Casualties.
          System Log:
          ${logs}
          
          Explain what the system tried to do based on the logs (e.g., did it lock doors? did it detect the threat?). 
          Keep it tactical and under 50 words.
      `;
      try {
          const result = await ai.models.generateContent({
              model: 'gemini-2.5-flash',
              contents: prompt
          });
          setLastSummary(result.text.toUpperCase());
          
          // Track Usage
          const usage = result.usageMetadata;
          setApiStats(prev => ({
              ...prev,
              apiCalls: prev.apiCalls + 1,
              inputTokens: prev.inputTokens + (usage?.promptTokenCount || 0),
              outputTokens: prev.outputTokens + (usage?.candidatesTokenCount || 0)
          }));

      } catch (e) {
          console.error(e);
      }
  };

  const tick = useCallback(() => {
    if (!worldRef.current) return;
    
    // FINISHED Logic
    if (worldRef.current.status === 'FINISHED' && !showEndScreen) {
        const finalWorld = worldRef.current;
        setShowEndScreen(true);
        generateMissionSummary(finalWorld);

        setHistory(prev => [...prev, {
            episode: prev.length + 1,
            saved: finalWorld.livesSaved,
            casualties: finalWorld.casualties,
            score: finalWorld.score
        }].slice(-50));

        // Auto Restart after delay
        if (config.autoRestart && isRunning) {
            resultTimeoutRef.current = setTimeout(() => {
                setGeneration(g => g + 1);
                initSim();
            }, RESULT_DISPLAY_TIME);
        } else {
            setIsRunning(false);
        }
        return;
    }

    if (worldRef.current.status === 'RUNNING') {
        const inputs = normalizeState(worldRef.current);
        const actions = brainRef.current.act(inputs); 
        const boolActions = actions.map(a => a > 0.5);
        
        const nextWorld = updateWorld(worldRef.current, boolActions, config);
        
        // Reward: Change in Score
        const reward = nextWorld.score - worldRef.current.score;
        brainRef.current.learnFromExperience(inputs, actions, reward);

        worldRef.current = nextWorld;
        setWorld(nextWorld);
    }
  }, [config, initSim, isRunning, showEndScreen]);

  useEffect(() => {
    const gameLoop = (timestamp: number) => {
      if (isRunning && !showEndScreen) {
        const fps = 30 * simSpeed;
        const throttle = 1000 / fps; 
        
        if (timestamp - lastTickTimeRef.current > throttle) {
           tick();
           lastTickTimeRef.current = timestamp;
           
           // Mock FPS tracking update slightly
           if (Math.random() > 0.95) {
               setApiStats(prev => ({ ...prev, fps: Math.round(1000 / (timestamp - lastTickTimeRef.current)) * simSpeed }));
           }
        }
      }
      animationFrameIdRef.current = requestAnimationFrame(gameLoop);
    };

    if (isRunning) {
        lastTickTimeRef.current = performance.now();
        animationFrameIdRef.current = requestAnimationFrame(gameLoop);
    } else {
        cancelAnimationFrame(animationFrameIdRef.current);
    }
    return () => {
        cancelAnimationFrame(animationFrameIdRef.current);
        if (resultTimeoutRef.current) clearTimeout(resultTimeoutRef.current);
    };
  }, [isRunning, tick, simSpeed, showEndScreen]);

  const toggleRun = () => {
      if(showEndScreen) {
          if (resultTimeoutRef.current) clearTimeout(resultTimeoutRef.current);
          setGeneration(g => g + 1);
          initSim();
          setIsRunning(true);
      } else {
          setIsRunning(!isRunning);
      }
  };
  
  const restartScenario = () => {
      setIsRunning(false);
      if (resultTimeoutRef.current) clearTimeout(resultTimeoutRef.current);
      initSim();
  };

  const fullReset = () => {
      setIsRunning(false);
      brainRef.current = new SimpleBrain(50, 8); 
      setHistory([]);
      setGeneration(1);
      if (resultTimeoutRef.current) clearTimeout(resultTimeoutRef.current);
      initSim();
  };

  return (
    <div className="flex h-screen w-screen bg-black font-mono overflow-hidden relative">
      
      {/* ADMIN OVERLAY */}
      {showAdmin && <AdminPanel onClose={() => setShowAdmin(false)} stats={apiStats} />}

      {/* SIDEBAR UI */}
      <div className="w-80 border-r-2 border-[#440000] flex flex-col p-6 bg-black z-20">
        <div className="mb-8 border-l-4 border-red-600 pl-4">
          <h1 className="text-4xl font-bold text-red-600 tracking-tighter leading-none">HIVE<br/>MIND</h1>
          <div className="text-[10px] text-red-800 tracking-[0.6em] mt-1">SENTIENT PROTOCOL</div>
        </div>
        
        <div className="space-y-6 flex-1 pr-2 overflow-y-auto custom-scrollbar">
          <div className="space-y-2">
            <button 
                onClick={toggleRun}
                className={`w-full py-4 px-4 text-xs font-bold tracking-[0.2em] uppercase border transition-all ${
                  isRunning 
                    ? 'bg-red-900/20 border-red-500 text-red-500 animate-pulse' 
                    : 'bg-transparent border-slate-800 text-slate-500 hover:border-red-800 hover:text-red-400'
                }`}
              >
                {isRunning ? 'Running Simulation' : (showEndScreen ? 'Next Simulation' : 'Run Simulation')}
            </button>
            
            <button 
                onClick={restartScenario}
                className="w-full py-2 px-4 text-[10px] font-bold tracking-[0.2em] uppercase border border-slate-800 text-yellow-600 hover:border-yellow-800 hover:text-yellow-400 transition-all"
            >
                RESTART SCENARIO
            </button>
          </div>

          <div className="space-y-4">
             <div className="text-[10px] text-red-800 font-bold border-b border-red-900/30 pb-1">SIMULATION PARAMETERS</div>
             <div className="space-y-1">
               <label className="text-[10px] text-slate-500 uppercase">Threat Origin</label>
               <select 
                 className="w-full bg-[#050505] border border-slate-800 text-slate-300 text-[10px] p-2"
                 value={config.attackerStartLocation}
                 onChange={(e) => setConfig({...config, attackerStartLocation: e.target.value as any})}
               >
                 <option value="OUTSIDE">EXTERNAL (MAIN ENTRY)</option>
                 <option value="INSIDE">INTERNAL (HALLWAY)</option>
               </select>
             </div>
             <div className="space-y-1">
               <label className="text-[10px] text-slate-500 uppercase">System Speed: x{simSpeed}</label>
               <input 
                  type="range" min="1" max="5" 
                  value={simSpeed} onChange={(e) => setSimSpeed(Number(e.target.value))}
                  className="w-full h-1 bg-slate-800 rounded-none accent-red-600"
               />
             </div>
          </div>
          
          <div className="mt-4 p-3 bg-red-950/10 border border-red-900/20 min-h-[100px]">
             <div className="text-[9px] text-red-600 font-bold mb-2">>> TACTICAL SUMMARY</div>
             <p className="text-[10px] text-red-400/80 leading-relaxed font-mono typing-effect">
                 {lastSummary}
             </p>
          </div>
        </div>
        
        <div className="mt-4 pt-4 border-t border-red-900/30 space-y-2">
            <button onClick={() => setShowAdmin(true)} className="w-full py-2 text-[9px] text-cyan-600 hover:text-cyan-400 uppercase border border-transparent hover:border-cyan-900/50 hover:bg-cyan-950/20 transition-all">
                // ADMIN CONSOLE
            </button>
            <button onClick={fullReset} className="w-full py-2 text-[9px] text-slate-600 hover:text-red-600 uppercase border border-transparent hover:border-red-900/50">
                // FULL SYSTEM WIPE
            </button>
        </div>
      </div>

      {/* MAIN VIEWPORT */}
      <div className="flex-1 flex flex-col p-6 bg-[#030303] relative">
         <div className="absolute inset-0 pointer-events-none opacity-30"
              style={{ backgroundImage: 'linear-gradient(rgba(50,0,0,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(50,0,0,0.1) 1px, transparent 1px)', backgroundSize: '40px 40px' }}>
         </div>

         <div className="flex justify-between items-center mb-4 z-10">
             <div className="flex items-center gap-2">
                 <div className={`w-2 h-2 rounded-full ${isRunning ? 'bg-red-500 animate-pulse' : 'bg-slate-700'}`}></div>
                 <span className="text-xs text-red-500 tracking-widest font-bold">SECTOR VIEW // LEVEL 1</span>
             </div>
             <div className="text-[10px] text-red-900">GEN_{generation.toString().padStart(4, '0')}</div>
         </div>

        <div className="flex-1 min-h-0 flex gap-6 z-10 relative">
           <div className="flex-1 aspect-[4/3] max-w-[900px] mx-auto shadow-2xl shadow-red-900/10 border border-red-900/20 relative">
             {world && <SchoolMap world={world} />}
             
             {/* END SCREEN OVERLAY */}
             {showEndScreen && world && (
                 <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center z-50 animate-in fade-in duration-300">
                     <div className={`text-6xl font-black tracking-tighter mb-4 ${
                         world.outcome === 'VICTORY' ? 'text-green-500 drop-shadow-[0_0_10px_rgba(0,255,0,0.5)]' :
                         world.outcome === 'STALEMATE' ? 'text-yellow-500' : 
                         'text-red-600 drop-shadow-[0_0_15px_rgba(255,0,0,0.8)]'
                     }`}>
                         {world.outcome || 'TERMINATED'}
                     </div>
                     <div className="text-xl text-slate-300 font-mono tracking-widest uppercase mb-8 border-b border-slate-700 pb-2">
                         {world.outcomeText}
                     </div>
                     <div className="flex gap-8 text-center">
                         <div>
                             <div className="text-sm text-slate-500">SAVED</div>
                             <div className="text-3xl text-green-400 font-bold">{world.livesSaved}</div>
                         </div>
                         <div>
                             <div className="text-sm text-slate-500">LOSSES</div>
                             <div className="text-3xl text-red-500 font-bold">{world.casualties}</div>
                         </div>
                     </div>
                     <div className="mt-8 text-[10px] text-slate-600 animate-pulse">
                         ANALYZING TACTICAL DATA...
                     </div>
                 </div>
             )}
           </div>
           
           <div className="w-72 flex flex-col">
             {world && <Dashboard currentSim={world} history={history} generation={generation} />}
           </div>
        </div>
      </div>
    </div>
  );
};

export default App;