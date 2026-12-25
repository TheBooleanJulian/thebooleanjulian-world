// Motion along a curve, shared by traffic and Straits Run's online play (which predicts where other players are).
/** Moves something along the curve it is on: forward at v, turning at rate (rad/s). Its nose points along -z at yaw 0. */
export function arc(x: number, z: number, yaw: number, v: number, rate: number, t: number): [x: number, z: number, yaw: number] {
  const mid = yaw + (rate * t) / 2, u = (rate * t) / 2, d = v * t * (Math.abs(u) > 1e-4 ? Math.sin(u) / u : 1); return [x - Math.sin(mid) * d, z - Math.cos(mid) * d, yaw + rate * t];
}
