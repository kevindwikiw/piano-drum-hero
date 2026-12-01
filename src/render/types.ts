export interface KeyPosition {
  midi: number;
  x: number;
  y: number;
  width: number;
  height: number;
  isBlack: boolean;
}

export interface KeyLayout {
  whiteKeys: KeyPosition[];
  blackKeys: KeyPosition[];
  keyMap: Map<number, KeyPosition>;
  totalWidth: number;
}
