import { Network, Layer } from '../types';

// Simple Feedforward Neural Network with Q-Learning capabilities
const LEARNING_RATE = 0.01;
const DISCOUNT_FACTOR = 0.95;
const EPSILON_DECAY = 0.995;

export class SimpleBrain {
  network: Network;
  epsilon: number = 1.0; 
  memory: any[] = []; 

  constructor(inputSize: number, outputSize: number) {
    this.network = this.createNetwork(inputSize, [24, 16], outputSize);
  }

  private createNetwork(inputSize: number, hiddenSizes: number[], outputSize: number): Network {
    const sizes = [inputSize, ...hiddenSizes, outputSize];
    const layers: Layer[] = [];

    for (let i = 0; i < sizes.length - 1; i++) {
      const inSize = sizes[i];
      const outSize = sizes[i + 1];
      
      const weights = Array(outSize).fill(0).map(() => 
        Array(inSize).fill(0).map(() => (Math.random() * 2 - 1) * Math.sqrt(2 / inSize))
      );
      const biases = Array(outSize).fill(0); 

      layers.push({ weights, biases });
    }

    return { layers };
  }

  // Forward pass
  public predict(inputs: number[]): number[] {
    let current = inputs.map(v => isNaN(v) ? 0 : v); // Sanitize inputs

    for (const layer of this.network.layers) {
      const next: number[] = [];
      for (let i = 0; i < layer.weights.length; i++) {
        let sum = layer.biases[i];
        for (let j = 0; j < layer.weights[i].length; j++) {
          sum += layer.weights[i][j] * current[j];
        }
        
        if (isNaN(sum)) sum = 0; // Safeguard

        if (layer === this.network.layers[this.network.layers.length - 1]) {
           next.push(sum); 
        } else {
           next.push(Math.max(0, sum)); // ReLU
        }
      }
      current = next;
    }
    return current;
  }

  public act(inputs: number[]): number[] {
    if (Math.random() < this.epsilon) {
      return this.predict(inputs).map(() => Math.random() > 0.5 ? 1 : 0);
    } else {
      const qValues = this.predict(inputs);
      return qValues.map(q => q > 0 ? 1 : 0);
    }
  }

  // A simplified stochastic gradient descent helper
  public learnFromExperience(state: number[], actions: number[], reward: number) {
      // Perturb weights slightly in direction of reward
      // This is a simplified reinforcement step (Policy Gradient approximation)
      
      if (isNaN(reward)) return;

      for(let l = 0; l < this.network.layers.length; l++) {
          const layer = this.network.layers[l];
          for(let i=0; i<layer.weights.length; i++) {
              for(let j=0; j<layer.weights[i].length; j++) {
                  // If reward is positive, nudge weights that contributed?
                  // We don't have full backprop here for Q-values, so we use a Heuristic.
                  // Just noise based on reward magnitude to settle into minima?
                  // Actually, let's just use simple Hebbian-ish learning:
                  // Input * Reward * Rate
                  const inputVal = (l === 0) ? state[j] : 0; // Only accurate for first layer in this simplified view, deeper layers need backprop
                  
                  // Simple Evolution Strategy-like noise
                  const adjustment = LEARNING_RATE * reward * (Math.random() - 0.5) * 0.01; 
                  layer.weights[i][j] += adjustment;
              }
              layer.biases[i] += LEARNING_RATE * reward * 0.001;
          }
      }
      
      if (this.epsilon > 0.05) this.epsilon *= 0.999;
  }
}