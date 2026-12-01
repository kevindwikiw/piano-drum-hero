export class AudioDetector {
  private lastEnergy: number = 0;
  private minOnsetEnergy: number;

  constructor(minOnsetEnergy: number = 0.05) {
    this.minOnsetEnergy = minOnsetEnergy;
  }

  /**
   * Evaluates if the current audio buffer contains a fresh note attack/onset
   */
  public isOnset(buffer: Float32Array): boolean {
    let sum = 0;
    for (let i = 0; i < buffer.length; i++) {
      sum += buffer[i] * buffer[i];
    }
    const currentEnergy = Math.sqrt(sum / buffer.length);
    const delta = currentEnergy - this.lastEnergy;
    this.lastEnergy = currentEnergy;

    return currentEnergy >= this.minOnsetEnergy && delta > this.minOnsetEnergy * 0.5;
  }

  public reset(): void {
    this.lastEnergy = 0;
  }
}
