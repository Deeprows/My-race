// Rapier physics for the player's car and nearby traffic. Flat 2D world: x = across the road, y = the game's z.
import RAPIER from '@dimforge/rapier2d-compat';

let ready = false;
RAPIER.init().then(() => { ready = true; });

const MASS = { bus: 4, truck: 3.5, firetruck: 3.5, delivery: 2.2, van: 1.8, suv: 1.5 };
const EDGE = 9, TRAFFIC_EDGE = 8.7, STEP = 1 / 120;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function makePhysics() {
  let world, me, meShape;
  const cars = new Map(); // traffic object -> { body, shape }

  function add(halfLength, mass) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations().setCcdEnabled(true).setCanSleep(false));
    const shape = world.createCollider(RAPIER.ColliderDesc.cuboid(1.075, halfLength).setMass(mass).setRestitution(0.2).setFriction(0.15), body);
    return { body, shape };
  }

  // Moves the player (and any traffic close by) one frame. Returns the traffic cars being touched.
  function step(dt, c, { steerVx, grip, traffic, tz, airborne, shielded }) {
    c.vx = (c.vx || 0) + (steerVx - (c.vx || 0)) * Math.min(1, dt * grip); // tyres take time to change direction
    if (!ready) { c.x = clamp(c.x + c.vx * dt, -EDGE, EDGE); c.z -= c.v * dt; return []; }
    if (!world) {
      world = new RAPIER.World({ x: 0, y: 0 });
      ({ body: me, shape: meShape } = add(2.15, 1.4));
    }
    meShape.setMass(shielded ? 40 : 1.4);
    me.setTranslation({ x: c.x, y: c.z }, true);
    me.setLinvel({ x: c.vx, y: -c.v }, true);

    const near = new Set(airborne ? [] : traffic.filter(t => !t.gone && Math.abs(tz(t) - c.z) < 25));
    for (const [t, car] of cars) if (!near.has(t)) { world.removeRigidBody(car.body); cars.delete(t); }
    for (const t of near) {
      if (!cars.has(t)) cars.set(t, add(t.len / 2, MASS[t.type] || 1.3));
      const { body } = cars.get(t);
      t.kick ||= 0; t.vx ||= 0;
      body.setTranslation({ x: t.x, y: tz(t) - t.dir * t.v * dt }, true); // where it was a frame ago
      body.setLinvel({ x: t.vx, y: t.dir * t.v + t.kick }, true);
    }

    const n = Math.max(1, Math.ceil(dt / STEP)), touched = new Set();
    world.timestep = dt / n;
    for (let i = 0; i < n; i++) {
      world.step();
      for (const [t, car] of cars) world.contactPair(meShape, car.shape, m => { if (m.numContacts()) touched.add(t); });
    }

    const p = me.translation(), v = me.linvel();
    c.x = p.x; c.z = p.y; c.vx = v.x; c.v = Math.max(0, -v.y);
    if (Math.abs(c.x) > EDGE) { c.x = clamp(c.x, -EDGE, EDGE); c.vx *= -0.35; } // bounce off the barrier

    for (const [t, { body }] of cars) {
      const q = body.translation(), u = body.linvel(), fade = Math.exp(-2.5 * dt);
      t.x = clamp(q.x, -TRAFFIC_EDGE, TRAFFIC_EDGE);
      t.z0 += q.y - tz(t); // keep any shove along the road
      t.vx = u.x * fade; t.kick = (u.y - t.dir * t.v) * fade;
    }
    return [...touched];
  }

  return { step };
}
