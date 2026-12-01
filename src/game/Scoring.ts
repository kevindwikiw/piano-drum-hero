export type HitRating = "perfect" | "good" | "miss";

export interface HitScore {
  rating: HitRating;
  points: number;
  timeDelta: number;
}

export class ScoreTracker {
  private score: number = 0;
  private combo: number = 0;
  private maxCombo: number = 0;

  public evaluateHit(timeDelta: number): HitScore {
    const absDelta = Math.abs(timeDelta);

    if (absDelta <= 0.06) {
      this.combo++;
      const points = 100 + this.combo * 10;
      this.score += points;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      return { rating: "perfect", points, timeDelta };
    } else if (absDelta <= 0.16) {
      this.combo++;
      const points = 50 + this.combo * 5;
      this.score += points;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      return { rating: "good", points, timeDelta };
    } else {
      this.combo = 0;
      return { rating: "miss", points: 0, timeDelta };
    }
  }

  public registerMiss(): void {
    this.combo = 0;
  }

  public getScore(): number {
    return this.score;
  }

  public getCombo(): number {
    return this.combo;
  }

  public getMaxCombo(): number {
    return this.maxCombo;
  }

  public reset(): void {
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
  }
}
