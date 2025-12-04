
export enum AgentType {
  INNOCENT = 'INNOCENT',
  ATTACKER = 'ATTACKER',
  STAFF = 'STAFF'
}

export enum AgentState {
  ALIVE = 'ALIVE',
  DEAD = 'DEAD',
  ESCAPED = 'ESCAPED'
}

export interface Position {
  x: number;
  y: number;
}

export interface Agent {
  id: number;
  type: AgentType;
  state: AgentState;
  position: Position;
  velocity: Position;
  isRevealed: boolean; 
  roomId: string | null; 
}

export type DoorState = 'OPEN' | 'CLOSED' | 'JAMMED';

export interface Door {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  roomId: string; // The room this door connects to (or 'main')
  isLocked: boolean;
  state: DoorState; // Replaces isOpen
  lastToggleTime: number; 
}

export interface Room {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  name: string;
}

export interface Obstacle {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'TABLE' | 'SHELF' | 'PILLAR';
}

export interface Sensor {
  id: string;
  type: 'MOTION' | 'AUDIO' | 'CAMERA';
  position: Position;
  range: number;
  active: boolean;
  lastReading: number; // 0-1 intensity
}

export interface StaticWall {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WorldState {
  agents: Agent[];
  doors: Door[];
  rooms: Room[];
  obstacles: Obstacle[];
  sensors: Sensor[];
  walls: StaticWall[]; // Visual only, physics uses 'walkable' logic
  width: number;
  height: number;
  time: number;
  score: number;
  status: 'IDLE' | 'RUNNING' | 'FINISHED';
  outcome?: 'VICTORY' | 'DEFEAT' | 'STALEMATE'; 
  outcomeText?: string; 
  livesSaved: number;
  casualties: number;
  lastEventTime: number; 
  aiSummary?: string; 
  logs: string[]; // System Command Logs
}

export interface SimulationConfig {
  populationSize: number;
  attackerStartLocation: 'INSIDE' | 'OUTSIDE';
  sensorDensity: 'LOW' | 'MEDIUM' | 'HIGH';
  autoRestart: boolean;
}

// Neural Net Types
export interface Layer {
  weights: number[][];
  biases: number[];
}

export interface Network {
  layers: Layer[];
}
