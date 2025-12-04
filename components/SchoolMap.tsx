
import React from 'react';
import { WorldState, AgentType, AgentState } from '../types';

interface Props {
  world: WorldState;
}

const SchoolMap: React.FC<Props> = ({ world }) => {
  let tintColor = 'transparent';
  if (world.status === 'FINISHED') {
      if (world.outcome === 'VICTORY') tintColor = 'rgba(0, 255, 0, 0.1)';
      else if (world.outcome === 'DEFEAT') tintColor = 'rgba(255, 0, 0, 0.1)';
      else tintColor = 'rgba(255, 255, 0, 0.1)';
  }

  return (
    <div className="relative w-full h-full bg-[#110505] rounded-sm overflow-hidden border-2 border-[#550000] shadow-[0_0_30px_rgba(255,0,0,0.15)]">
      {/* Overlay Tint */}
      <div className="absolute inset-0 pointer-events-none z-0 transition-colors duration-1000" style={{ backgroundColor: tintColor }}></div>

      {/* Grid Pattern */}
      <div className="absolute inset-0 pointer-events-none opacity-20" 
           style={{ 
             backgroundImage: 'radial-gradient(#550000 1px, transparent 1px)', 
             backgroundSize: '20px 20px' 
           }}>
      </div>

      <svg viewBox={`0 0 ${world.width} ${world.height}`} className="w-full h-full relative z-10">
        
        {/* FLOOR PLAN (Walkable Areas) */}
        <rect x="50" y="250" width="700" height="100" fill="#1a0a0a" stroke="#331111" />
        
        {world.rooms.map(room => (
          <g key={room.id}>
            <rect 
              x={room.x} y={room.y} width={room.width} height={room.height} 
              fill="#220a0a" stroke="#441111" strokeWidth="2"
            />
            <text x={room.x + 10} y={room.y + 20} fill="#662222" fontSize="14" fontWeight="bold" className="font-mono">{room.name}</text>
          </g>
        ))}

        <rect x="0" y="270" width="50" height="60" fill="#1a0a0a" stroke="none" />
        <rect x="750" y="270" width="50" height="60" fill="#1a0a0a" stroke="none" />
        
        <text x="10" y="265" fill="#444" fontSize="10" className="font-mono">MAIN ENTRY</text>
        <text x="740" y="265" fill="#00ff00" fontSize="10" className="font-mono">EVAC ZONE</text>

        {world.obstacles.map(obs => (
            <rect key={obs.id} x={obs.x} y={obs.y} width={obs.width} height={obs.height} fill="#331111" stroke="#552222" />
        ))}

        {world.doors.map(door => {
           let fill = "#00ff00";
           let stroke = "none";
           if (door.state === 'CLOSED') {
             fill = "#ff0000";
             stroke = "#ffaaaa";
           } else if (door.state === 'JAMMED') {
             fill = "#ffaa00";
             stroke = "#ffff00";
           }

           return (
            <g key={door.id} transform={`translate(${door.x}, ${door.y})`}>
              <rect 
                  x={0} y={0} width={door.width} height={door.height}
                  fill={fill}
                  opacity={0.6}
              />
              {door.state !== 'OPEN' && <rect x={0} y={0} width={door.width} height={door.height} stroke={stroke} strokeWidth="1" fill="none" />}
            </g>
           );
        })}

        {world.sensors.map(sensor => {
             if (sensor.type === 'AUDIO') {
                 return (
                     <g key={sensor.id}>
                        {sensor.lastReading > 0.1 && (
                            <circle cx={sensor.position.x} cy={sensor.position.y} r={sensor.lastReading * 120} fill="none" stroke="#ffaa00" opacity={0.5}>
                                <animate attributeName="r" from="10" to="120" dur="0.5s" />
                                <animate attributeName="opacity" from="0.8" to="0" dur="0.5s" />
                            </circle>
                        )}
                        <rect x={sensor.position.x-3} y={sensor.position.y-3} width="6" height="6" fill="#ffaa00" />
                     </g>
                 )
             }
             return (
               <g key={sensor.id}>
                 <circle cx={sensor.position.x} cy={sensor.position.y} r="2" fill="#00ccff" />
                 {sensor.lastReading > 0.2 && <circle cx={sensor.position.x} cy={sensor.position.y} r={sensor.range} fill="none" stroke="#00ccff" opacity="0.1" />}
               </g>
             );
        })}

        {world.agents.map(agent => {
          let color = '#00ff00';
          if (agent.state === AgentState.DEAD) return <path key={agent.id} d={`M${agent.position.x-3},${agent.position.y-3} L${agent.position.x+3},${agent.position.y+3} M${agent.position.x+3},${agent.position.y-3} L${agent.position.x-3},${agent.position.y+3}`} stroke="#444" strokeWidth="2" />;
          if (agent.state === AgentState.ESCAPED) color = '#0088ff';
          if (agent.type === AgentType.ATTACKER) {
              if (agent.isRevealed) {
                  color = '#ff0000';
                  // Laser Sight
                  return (
                      <g key={agent.id}>
                        <circle cx={agent.position.x} cy={agent.position.y} r={5} fill="red" className="animate-pulse" />
                        <circle cx={agent.position.x} cy={agent.position.y} r={8} stroke="red" fill="none" opacity="0.5" />
                      </g>
                  )
              }
              else color = '#00ff00'; 
          }
          
          return (
            <circle key={agent.id} cx={agent.position.x} cy={agent.position.y} r={3} fill={color} className="transition-all duration-75" />
          );
        })}
      </svg>
    </div>
  );
};

export default SchoolMap;
