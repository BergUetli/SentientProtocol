
import { Agent, AgentState, AgentType, Door, Position, Room, Sensor, WorldState, SimulationConfig, Obstacle, StaticWall } from '../types';

export const WORLD_WIDTH = 800;
export const WORLD_HEIGHT = 600;

const AGENT_SPEED = 2.0;
const ATTACKER_SPEED = 2.3; 
const DOOR_COOLDOWN = 60; 
const STUCK_TIMEOUT = 400; 

// Grid size for Pathfinding (matches Door width roughly)
const GRID_CELL_SIZE = 40;

const dist = (p1: Position, p2: Position) => Math.hypot(p1.x - p2.x, p1.y - p2.y);
const pointInRect = (p: Position, r: {x:number, y:number, width:number, height:number}) => 
    p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

// Raycast for Line of Sight
const hasLineOfSight = (p1: Position, p2: Position, world: WorldState): boolean => {
    const steps = 15; // Increased precision
    for(let i=1; i<steps; i++) {
        const t = i/steps;
        const tx = p1.x + (p2.x - p1.x) * t;
        const ty = p1.y + (p2.y - p1.y) * t;
        if (!canMoveTo(tx, ty, world)) return false; // Hit a wall
    }
    return true;
};

// --- A* PATHFINDING ---
interface GridNode {
    x: number;
    y: number; // Grid coordinates
    g: number; // Cost from start
    h: number; // Heuristic to end
    f: number; // Total cost
    parent: GridNode | null;
}

const findPath = (start: Position, end: Position, world: WorldState): Position | null => {
    // Convert world coords to grid coords
    const startX = Math.floor(start.x / GRID_CELL_SIZE);
    const startY = Math.floor(start.y / GRID_CELL_SIZE);
    const endX = Math.floor(end.x / GRID_CELL_SIZE);
    const endY = Math.floor(end.y / GRID_CELL_SIZE);

    if (startX === endX && startY === endY) return end; // Already there

    const openList: GridNode[] = [];
    const closedList: Set<string> = new Set();
    const openSetCheck: Set<string> = new Set(); // For fast lookup

    openList.push({ x: startX, y: startY, g: 0, h: 0, f: 0, parent: null });
    openSetCheck.add(`${startX},${startY}`);

    let iterations = 0;
    const MAX_ITERATIONS = 300; // Performance Safety Cap

    while (openList.length > 0 && iterations < MAX_ITERATIONS) {
        iterations++;
        // Get node with lowest f
        openList.sort((a, b) => a.f - b.f);
        const current = openList.shift()!;
        const currentKey = `${current.x},${current.y}`;
        openSetCheck.delete(currentKey);
        closedList.add(currentKey);

        // Reached target?
        if (current.x === endX && current.y === endY) {
            // Reconstruct path: Return the center of the NEXT node
            let curr: GridNode | null = current;
            while (curr.parent && (curr.parent.x !== startX || curr.parent.y !== startY)) {
                curr = curr.parent;
            }
            return { 
                x: curr.x * GRID_CELL_SIZE + GRID_CELL_SIZE/2, 
                y: curr.y * GRID_CELL_SIZE + GRID_CELL_SIZE/2 
            };
        }

        // Neighbors
        const neighbors = [
            { x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }
        ];

        for (const offset of neighbors) {
            const nx = current.x + offset.x;
            const ny = current.y + offset.y;
            const nKey = `${nx},${ny}`;

            if (closedList.has(nKey)) continue;

            // Collision Check (Center of grid cell)
            const worldPx = { 
                x: nx * GRID_CELL_SIZE + GRID_CELL_SIZE/2, 
                y: ny * GRID_CELL_SIZE + GRID_CELL_SIZE/2 
            };
            
            if (!canMoveTo(worldPx.x, worldPx.y, world)) continue;

            const g = current.g + 1;
            const h = Math.abs(nx - endX) + Math.abs(ny - endY);
            const f = g + h;

            const existing = openList.find(n => n.x === nx && n.y === ny);
            if (existing) {
                if (g < existing.g) {
                    existing.g = g;
                    existing.f = f;
                    existing.parent = current;
                }
            } else {
                openList.push({ x: nx, y: ny, g, h, f, parent: current });
                openSetCheck.add(nKey);
            }
        }
    }
    return null; // No path found
};


export const createInitialWorld = (config: SimulationConfig): WorldState => {
  // --- LAYOUT DEFINITION ---
  const corridorRect = { x: 50, y: 250, width: 700, height: 100 }; // Central Spine
  const entranceRect = { x: 0, y: 270, width: 50, height: 60 }; // Main Entrance Hall
  const exitRect = { x: 750, y: 270, width: 50, height: 60 }; // Exit Hall

  const roomWidth = 180;
  const roomHeight = 180;
  
  const rooms: Room[] = [
    { id: 'r1', name: 'SECTOR 1A', x: 50, y: 50, width: roomWidth, height: roomHeight },
    { id: 'r2', name: 'SECTOR 1B', x: 250, y: 50, width: roomWidth, height: roomHeight },
    { id: 'r3', name: 'BIO-LAB', x: 450, y: 50, width: 300, height: roomHeight }, 
    
    { id: 'r4', name: 'SECTOR 2A', x: 50, y: 370, width: roomWidth, height: roomHeight },
    { id: 'r5', name: 'SECTOR 2B', x: 250, y: 370, width: roomWidth, height: roomHeight },
    { id: 'r6', name: 'SERVER RM', x: 450, y: 370, width: 300, height: roomHeight },
  ];

  const doors: Door[] = [];
  const obstacles: Obstacle[] = [];
  const sensors: Sensor[] = [];
  
  doors.push({
      id: 'd_main', roomId: 'main_entrance',
      x: 40, y: 270, width: 10, height: 60,
      isLocked: false, state: 'OPEN', lastToggleTime: -9999
  });
  
  doors.push({
      id: 'd_exit', roomId: 'extraction',
      x: 750, y: 270, width: 10, height: 60,
      isLocked: false, state: 'OPEN', lastToggleTime: -9999
  });

  rooms.forEach(room => {
      const isTop = room.y < 250;
      const doorW = 40;
      const doorH = 10;
      const doorX = room.x + (room.width / 2) - (doorW / 2);
      const doorY = isTop ? room.y + room.height : room.y - doorH; 
      
      doors.push({
          id: `d_${room.id}`,
          roomId: room.id,
          x: doorX,
          y: doorY,
          width: doorW,
          height: doorH,
          isLocked: false,
          state: 'OPEN',
          lastToggleTime: -999
      });

      const numObstacles = Math.floor(Math.random() * 4) + 2;
      for(let k=0; k<numObstacles; k++) {
          obstacles.push({
              id: `obs_${room.id}_${k}`,
              type: 'TABLE',
              x: room.x + 20 + Math.random() * (room.width - 50),
              y: room.y + 20 + Math.random() * (room.height - 50),
              width: 30,
              height: 20
          });
      }

      sensors.push({
        id: `s_audio_${room.id}`, type: 'AUDIO',
        position: { x: room.x + 20, y: room.y + 20 },
        range: 500, active: true, lastReading: 0
      });
      
      if (config.sensorDensity !== 'LOW') {
          sensors.push({ 
            id: `s_motion_${room.id}`, type: 'MOTION', 
            position: { x: room.x + room.width/2, y: room.y + room.height/2 }, 
            range: 160, active: true, lastReading: 0 
          });
      }
  });
  
  sensors.push({ id: 'cam_1', type: 'CAMERA', position: { x: 200, y: 300 }, range: 250, active: true, lastReading: 0 });
  sensors.push({ id: 'cam_2', type: 'CAMERA', position: { x: 500, y: 300 }, range: 250, active: true, lastReading: 0 });

  // --- POPULATION ---
  const agents: Agent[] = [];
  
  for (let i = 0; i < config.populationSize; i++) {
    const startInRoom = Math.random() > 0.3; 
    let pos = { x: 0, y: 0 };
    let roomId = null;
    let safe = false;
    let attempts = 0;

    while(!safe && attempts < 20) {
        if (startInRoom) {
            const room = rooms[Math.floor(Math.random() * rooms.length)];
            roomId = room.id;
            pos = {
                x: room.x + 20 + Math.random() * (room.width - 40),
                y: room.y + 20 + Math.random() * (room.height - 40)
            };
        } else {
            pos = { x: 80 + Math.random() * 600, y: 260 + Math.random() * 80 };
            roomId = null;
        }
        if (!obstacles.some(o => pointInRect(pos, o))) safe = true;
        attempts++;
    }
    if(!safe) pos = { x: 400, y: 300 };

    agents.push({
      id: i,
      type: AgentType.INNOCENT,
      state: AgentState.ALIVE,
      position: pos,
      velocity: { x: (Math.random() - 0.5), y: (Math.random() - 0.5) },
      isRevealed: true,
      roomId
    });
  }

  // --- THREAT ---
  const attackerPos = config.attackerStartLocation === 'OUTSIDE' 
    ? { x: 20, y: 300 } 
    : { x: 400, y: 300 }; 

  agents.push({
    id: 999,
    type: AgentType.ATTACKER,
    state: AgentState.ALIVE,
    position: attackerPos,
    velocity: { x: 0, y: 0 },
    isRevealed: false,
    roomId: null
  });

  return {
    agents,
    doors,
    rooms,
    obstacles,
    sensors,
    walls: [],
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    time: 0,
    score: 0,
    status: 'RUNNING',
    livesSaved: 0,
    casualties: 0,
    lastEventTime: 0,
    logs: ['>> SYSTEM INITIALIZED', '>> SENSORS ONLINE', '>> PROTOCOL: PROTECT']
  };
};

export const updateWorld = (world: WorldState, actions: boolean[], config: SimulationConfig): WorldState => {
  const nextWorld: WorldState = {
    ...world,
    agents: world.agents.map(a => ({ ...a, position: {...a.position}, velocity: {...a.velocity} })),
    doors: world.doors.map(d => ({ ...d })),
    sensors: world.sensors.map(s => ({ ...s })),
    logs: [...world.logs],
    time: world.time + 1
  };

  if (nextWorld.status !== 'RUNNING') return nextWorld;

  // 1. Actions
  nextWorld.doors.forEach((door, idx) => {
    if (idx < actions.length && actions[idx] !== undefined) {
      if (door.id === 'd_main' || door.id === 'd_exit') return;

      if (door.state === 'JAMMED') return; // Cannot toggle jammed doors

      if (nextWorld.time - door.lastToggleTime > DOOR_COOLDOWN) {
          const desiredLockState = actions[idx];
          // Check if action effectively changes state (True = Locked/Closed)
          const currentlyClosed = door.state === 'CLOSED';
          
          if (currentlyClosed !== desiredLockState) {
              
              // Small chance to JAM when toggling rapidly or randomly (0.5% chance)
              if (Math.random() < 0.005) {
                  door.state = 'JAMMED';
                  nextWorld.logs.push(`>> ERROR: DOOR JAMMED - ${door.roomId}`);
              } else {
                  door.isLocked = desiredLockState;
                  door.state = desiredLockState ? 'CLOSED' : 'OPEN';
                  
                  const roomName = world.rooms.find(r => r.id === door.roomId)?.name || door.roomId;
                  const actionText = desiredLockState ? 'SEALING' : 'UNLOCKING';
                  nextWorld.logs.push(`>> ${actionText}: ${roomName}`);
              }
              
              door.lastToggleTime = nextWorld.time;
              if (nextWorld.logs.length > 8) nextWorld.logs.shift();
          }
      }
    }
  });

  const attacker = nextWorld.agents.find(a => a.type === AgentType.ATTACKER);
  if (!attacker) return nextWorld;

  // 2. Reveal Logic
  const nearbyInnocents = nextWorld.agents.filter(a => 
    a.type === AgentType.INNOCENT && 
    a.state === AgentState.ALIVE &&
    dist(a.position, attacker.position) < 150
  );

  if (!attacker.isRevealed) {
    if (nextWorld.time > 100 || (nearbyInnocents.length > 0 && nextWorld.time > 30)) {
       attacker.isRevealed = true;
       nextWorld.logs.push(">> ALERT: THREAT DETECTED");
       nextWorld.logs.push(">> THREAT LEVEL: CRITICAL");
    }
  }

  // 3. Movement
  nextWorld.agents.forEach(agent => {
    if (agent.state === AgentState.DEAD) return;
    
    if (agent.state === AgentState.ESCAPED) {
         if (agent.position.x < 760) agent.position.x = 770;
         agent.position.x += (Math.random() - 0.5) * 0.5;
         return;
    }

    // Exit Condition
    if (agent.position.x > 780 && agent.position.y > 250 && agent.position.y < 350) {
        if (agent.type === AgentType.INNOCENT) {
            agent.state = AgentState.ESCAPED;
            nextWorld.livesSaved++;
            nextWorld.lastEventTime = nextWorld.time;
            nextWorld.logs.push(`>> SUBJECT EVACUATED (${nextWorld.livesSaved})`);
            if (nextWorld.logs.length > 8) nextWorld.logs.shift();
        }
        return; 
    }

    let target = { x: agent.position.x, y: agent.position.y };

    if (agent.type === AgentType.ATTACKER) {
      if (attacker.isRevealed) {
        // AGGRESSIVE AI WITH A*
        let closestDist = Infinity;
        let closestTarget = null;
        let visibleTarget = null;

        // 1. Scan for victims
        nextWorld.agents.forEach(victim => {
          if (victim.type === AgentType.INNOCENT && victim.state === AgentState.ALIVE) {
             const d = dist(agent.position, victim.position);
             const canSee = hasLineOfSight(agent.position, victim.position, nextWorld);
             
             if (canSee && d < closestDist) {
                 visibleTarget = victim.position;
                 closestDist = d;
             }
             if (d < closestDist) {
               closestDist = d;
               closestTarget = victim.position;
             }
          }
        });

        if (visibleTarget) {
            target = visibleTarget; // Chase visible directly
        } else if (closestTarget) {
            // Pathfind through doors if needed
            // Calculate path
            const pathStep = findPath(agent.position, closestTarget, nextWorld);
            if (pathStep) {
                target = pathStep;
            } else {
                target = closestTarget; // Fallback to wall bumping if no path
            }
        } else {
            target = { x: 400, y: 300 }; // Center
        }
      } else {
        target = { x: agent.position.x + 5, y: agent.position.y }; 
      }
    } else {
      // INNOCENT AI
      const panic = attacker.isRevealed ? 1 : 0;
      if (panic) {
          const dx = agent.position.x - attacker.position.x;
          const dy = agent.position.y - attacker.position.y;
          const distToThreat = Math.hypot(dx, dy);
          
          let goalX = 800; // Global Exit
          let goalY = 300;

          // HIERARCHICAL PATHFINDING
          // If in a room, the immediate goal is the ROOM DOOR
          if (agent.roomId) {
              const roomDoor = nextWorld.doors.find(d => d.roomId === agent.roomId);
              if (roomDoor) {
                  goalX = roomDoor.x + roomDoor.width / 2;
                  goalY = roomDoor.y + roomDoor.height / 2;
              }
          }

          const repelStr = 800 / (distToThreat + 10);
          const attractStr = 1.5;

          target = {
              x: agent.position.x + (dx/distToThreat * repelStr) + ((goalX - agent.position.x) * 0.01 * attractStr),
              y: agent.position.y + (dy/distToThreat * repelStr) + ((goalY - agent.position.y) * 0.01 * attractStr)
          };
      } else {
           if (nextWorld.time % 20 === 0) {
             agent.velocity = { x: (Math.random()-0.5) * 20, y: (Math.random()-0.5) * 20 };
           }
           target = { x: agent.position.x + agent.velocity.x, y: agent.position.y + agent.velocity.y };
      }
    }

    // --- PHYSICS ---
    const speed = agent.type === AgentType.ATTACKER ? ATTACKER_SPEED : AGENT_SPEED;
    const dx = target.x - agent.position.x;
    const dy = target.y - agent.position.y;
    const dLen = Math.hypot(dx, dy);
    
    if (dLen > 0.01) {
        const vx = (dx / dLen) * speed;
        const vy = (dy / dLen) * speed;

        if (canMoveTo(agent.position.x + vx, agent.position.y, nextWorld)) {
            agent.position.x += vx;
        } else {
            agent.velocity.x *= -0.5; 
        }

        if (canMoveTo(agent.position.x, agent.position.y + vy, nextWorld)) {
            agent.position.y += vy;
        } else {
            agent.velocity.y *= -0.5;
        }
    }

    const currentRoom = nextWorld.rooms.find(r => pointInRect(agent.position, r));
    agent.roomId = currentRoom ? currentRoom.id : null;
  });

  // 4. Combat
  if (attacker.isRevealed) {
     nextWorld.agents.forEach(victim => {
        if (victim.type === AgentType.INNOCENT && victim.state === AgentState.ALIVE) {
           const d = dist(attacker.position, victim.position);
           if (hasLineOfSight(attacker.position, victim.position, nextWorld)) {
               if(d < 180) { // Range
                   if(Math.random() > 0.92) { // 8% kill chance per tick if visible/close
                       victim.state = AgentState.DEAD;
                       nextWorld.casualties++;
                       nextWorld.lastEventTime = nextWorld.time;
                   }
               }
           }
        }
     });
  }

  // 5. Sensors
  const shotFired = nextWorld.casualties > world.casualties;
  nextWorld.sensors.forEach(s => {
      if (s.type === 'MOTION' || s.type === 'CAMERA') {
          const nearest = nextWorld.agents.reduce((min, a) => {
              if (a.state === AgentState.DEAD) return min;
              return Math.min(min, dist(s.position, a.position));
          }, Infinity);
          
          const reading = nearest < s.range ? (1 - nearest/s.range) : 0;
          s.lastReading = s.lastReading * 0.9 + reading * 0.1;
      } 
      else if (s.type === 'AUDIO') {
          s.lastReading = s.lastReading * 0.7; 
          if (shotFired) {
              const d = dist(s.position, attacker.position);
              if (d < s.range) {
                  const intensity = Math.max(0, 1 - (d / s.range));
                  s.lastReading = Math.max(s.lastReading, Math.min(1, intensity * 2)); 
              }
          }
      }
  });

  // 6. End Conditions
  const total = config.populationSize;
  const deadPct = nextWorld.casualties / total;
  const savedPct = nextWorld.livesSaved / total;
  const processed = (nextWorld.casualties + nextWorld.livesSaved) / total;
  const isStuck = (nextWorld.time - nextWorld.lastEventTime) > STUCK_TIMEOUT;

  if (processed >= 0.95 || isStuck || deadPct > 0.6) {
      nextWorld.status = 'FINISHED';
      
      // Determine Outcome
      if (isStuck) {
          nextWorld.outcome = 'STALEMATE';
          nextWorld.outcomeText = 'SYSTEM FAILURE: TIMEOUT';
      } else if (deadPct > 0.5) {
          nextWorld.outcome = 'DEFEAT';
          nextWorld.outcomeText = 'FAILURE: MASS CASUALTIES';
      } else if (savedPct > 0.7) {
          nextWorld.outcome = 'VICTORY';
          nextWorld.outcomeText = 'SUCCESS: EVACUATION';
      } else {
          nextWorld.outcome = 'VICTORY'; // Partial
          nextWorld.outcomeText = 'PARTIAL SUCCESS: CONTAINMENT';
      }

      nextWorld.logs.push(`>> ${nextWorld.outcomeText}`);
  }

  const deltaLives = nextWorld.livesSaved - world.livesSaved;
  const deltaDeaths = nextWorld.casualties - world.casualties;
  const reward = (deltaLives * 100) - (deltaDeaths * 200) - 0.1;
  nextWorld.score += reward;

  return nextWorld;
};

// Returns true if x,y is in a valid walkable zone
function canMoveTo(x: number, y: number, world: WorldState): boolean {
    const p = {x, y};
    if (world.obstacles.some(o => pointInRect(p, o))) return false;
    if (world.rooms.some(r => pointInRect(p, r))) return true;
    if (pointInRect(p, { x: 50, y: 250, width: 700, height: 100 })) return true;
    if (pointInRect(p, { x: 0, y: 270, width: 50, height: 60 })) return true; 
    if (pointInRect(p, { x: 750, y: 270, width: 50, height: 60 })) return true; 

    const inOpenDoor = world.doors.some(d => {
        const doorRect = { x: d.x - 2, y: d.y - 2, width: d.width + 4, height: d.height + 4 };
        // Valid if INSIDE door rect AND door is OPEN
        return pointInRect(p, doorRect) && d.state === 'OPEN';
    });
    if (inOpenDoor) return true;

    return false;
}
