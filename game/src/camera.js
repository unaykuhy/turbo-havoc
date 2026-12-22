// Chase camera with speed-sensitive framing, plus the garage orbit.
import * as THREE from 'three';

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.pos = new THREE.Vector3(0, 8, 18);
    this.look = new THREE.Vector3();
    this.shake = 0;
  }

  snap(racer) {
    const back = new THREE.Vector3(Math.sin(racer.heading), 0, Math.cos(racer.heading));
    this.pos.copy(racer.pos).addScaledVector(back, 13.5).setY(6.4);
    this.look.copy(racer.pos);
  }

  update(racer, dt, time) {
    const speedRatio = Math.min(1, Math.abs(racer.speed) / 62);
    const back = new THREE.Vector3(Math.sin(racer.heading), 0, Math.cos(racer.heading));
    const side = new THREE.Vector3(back.z, 0, -back.x);
    const dist = 12.6 + speedRatio * 3.4;
    const height = 5.9 + speedRatio * 1.1;
    const desired = racer.pos.clone()
      .addScaledVector(back, dist)
      .addScaledVector(side, -racer.steerVis * 1.6)
      .setY(height);
    const blend = 1 - Math.exp(-dt * 5.2);
    this.pos.lerp(desired, blend);
    const lookTarget = racer.pos.clone()
      .addScaledVector(back, -13)
      .addScaledVector(side, racer.steerVis * 2.2)
      .setY(1.7);
    this.look.lerp(lookTarget, 1 - Math.exp(-dt * 7));
    this.camera.position.copy(this.pos);
    if (this.shake > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.7;
      this.shake *= Math.exp(-dt * 7);
    }
    this.camera.lookAt(this.look);
    const targetFov = 62 + speedRatio * 9 + (racer.boostTimer > 0 ? 6 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }
  }

  orbit(center, radius, height, time, speed = 0.32) {
    const a = time * speed;
    this.camera.position.set(center.x + Math.cos(a) * radius, height, center.z + Math.sin(a) * radius);
    this.camera.lookAt(center.x, 1.5, center.z);
    if (Math.abs(this.camera.fov - 55) > 0.1) {
      this.camera.fov = 55;
      this.camera.updateProjectionMatrix();
    }
  }
}
