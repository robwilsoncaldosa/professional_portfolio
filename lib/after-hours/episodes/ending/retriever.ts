import {
  Bone,
  Euler,
  Group,
  InstancedBufferGeometry,
  Mesh,
  Object3D,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type AnimationClip,
  type BufferGeometry,
  type Interpolant,
  type Material,
  type MeshStandardMaterial,
  type Texture,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const FILE = '/after-hours/ending/golden-retriever.glb';
/** The model is in metres; the stage is not. */
export const SIZE = 2.45;

/** The movements that came with him. Each one starts and ends as he sits, so they can lie on top of each other. */
const MOVES = ['Breathe', 'Wag', 'Pant', 'Bark', 'DoubleBark', 'GivePaw', 'Hop', 'HoldLetter'] as const;
export type Move = (typeof MOVES)[number];

/** What he does right now. Angles in radians. */
export interface Pose {
  /** For each movement: the second it is at, and how much of it shows. */
  moves: Record<Move, { at: number; weight: number }>;
  /** The head against the body: left and right, down and up, tilted. */
  yaw: number;
  pitch: number;
  roll: number;
  /** Ears against his own movement, and one that twitches. */
  ears: number;
  twitch: number;
  gazeX: number;
  gazeY: number;
}

export const restingPose = (): Pose => ({
  moves: Object.fromEntries(MOVES.map((move) => [move, { at: 0, weight: 0 }])) as Pose['moves'],
  yaw: 0, pitch: 0, roll: 0, ears: 0, twitch: 0, gazeX: 0, gazeY: 0,
});

type Kind = 'quaternion' | 'position' | 'scale';
interface Track { joint: Object3D; kind: Kind; at: Interpolant; rest: number[] }

const NONE = new Quaternion();
const turn = new Quaternion();
const back = new Quaternion();
const euler = new Euler();

/** One movement, as what it adds to the way he sits. */
class Movement {
  readonly length: number;
  private readonly tracks: Track[] = [];

  constructor(clip: AnimationClip, joints: Map<string, Object3D>) {
    this.length = clip.duration;
    for (const track of clip.tracks) {
      const cut = track.name.lastIndexOf('.');
      const joint = joints.get(track.name.slice(0, cut));
      if (!joint) continue;
      const kind = track.name.slice(cut + 1) as Kind;
      const at = (track as unknown as { createInterpolant(): Interpolant }).createInterpolant();
      this.tracks.push({ joint, kind, at, rest: joint[kind].toArray() as number[] });
    }
  }

  add(time: number, weight: number) {
    for (const { joint, kind, at, rest } of this.tracks) {
      const value = at.evaluate(time) as ArrayLike<number>;
      if (kind === 'quaternion') {
        turn.set(value[0], value[1], value[2], value[3]);
        back.set(-rest[0], -rest[1], -rest[2], rest[3]);
        joint.quaternion.multiply(back.multiply(turn).slerp(NONE, 1 - weight));
      } else {
        const part = joint[kind];
        part.set(part.x + (value[0] - rest[0]) * weight, part.y + (value[1] - rest[1]) * weight, part.z + (value[2] - rest[2]) * weight);
      }
    }
  }
}

export interface Coats {
  coat: Material;
  /** Drawn `layers` times over the coat. */
  fur: Material;
  layers: number;
  /** Nose, lips, tongue, teeth, claws. */
  skin: Material;
  eye: Material;
  paper: Material;
  /** For the shadow: with and without joints. */
  shade: Material;
  shadeStiff: Material;
}

/** A golden retriever with 37 joints, and the letter that lies in front of him. */
export class Retriever {
  readonly root = new Group();
  readonly head: Object3D;
  /** Where his jaws hold the letter. */
  readonly grip: Object3D;
  readonly letter = new Group();
  readonly coat: Texture;
  private readonly neck: Object3D;
  private readonly ears: Object3D[];
  private readonly eyes: Object3D[];
  private readonly moves = {} as Record<Move, Movement>;
  private readonly sitting: { joint: Object3D; position: Vector3; quaternion: Quaternion; scale: Vector3 }[] = [];
  private readonly geometries = new Set<BufferGeometry>();
  private readonly skinned: SkinnedMesh[] = [];

  static async load(materials: Coats, shadowLayer: number) {
    const { scene, animations } = await new GLTFLoader().loadAsync(FILE);
    return new Retriever(scene, animations, materials, shadowLayer);
  }

  private constructor(model: Group, clips: AnimationClip[], materials: Coats, shadowLayer: number) {
    const joints = new Map<string, Object3D>();
    const meshes: Mesh[] = [];
    model.traverse((part) => {
      if (part instanceof Mesh) meshes.push(part);
      if (part instanceof Bone || part.name.startsWith('Eye_')) joints.set(part.name, part);
    });
    const named = (name: string) => {
      const found = model.getObjectByName(name);
      if (!found) throw new Error(`the dog has no ${name}`);
      return found;
    };
    this.head = named('Head');
    this.neck = named('Neck');
    this.grip = named('LetterGrip');
    joints.set('LetterGrip', this.grip);
    this.ears = [named('Ear_L'), named('Ear_R')];
    this.eyes = [named('Eye_L'), named('Eye_R')];
    const envelope = named('Letter');

    let coat: Texture | null = null;
    for (const mesh of meshes) {
      const { name, map } = mesh.material as MeshStandardMaterial;
      if (map) coat = map;
      this.geometries.add(mesh.geometry);
      mesh.frustumCulled = false;
      const stiff = !(mesh instanceof SkinnedMesh);
      mesh.material = name === 'Coat' ? materials.coat : name === 'Cornea' ? materials.eye : name === 'Paper' || name === 'Wax' ? materials.paper : materials.skin;
      const thrown = stiff ? new Mesh(mesh.geometry, materials.shadeStiff) : new SkinnedMesh(mesh.geometry, materials.shade);
      if (thrown instanceof SkinnedMesh && mesh instanceof SkinnedMesh) {
        thrown.bind(mesh.skeleton, mesh.bindMatrix);
        this.skinned.push(mesh);
      }
      if (name === 'Coat' && mesh instanceof SkinnedMesh) {
        const layers = new InstancedBufferGeometry();
        layers.index = mesh.geometry.index;
        layers.attributes = mesh.geometry.attributes;
        layers.instanceCount = materials.layers;
        this.geometries.add(layers);
        const fur = new SkinnedMesh(layers, materials.fur);
        fur.bind(mesh.skeleton, mesh.bindMatrix);
        fur.frustumCulled = false;
        mesh.add(fur);
      }
      thrown.frustumCulled = false;
      thrown.layers.set(shadowLayer);
      mesh.add(thrown);
    }
    if (!coat) throw new Error('the dog has no coat');
    this.coat = coat;

    // The letter lives in the room, not in his mouth.
    this.letter.add(envelope);
    envelope.position.set(0, 0, 0);
    envelope.quaternion.identity();
    envelope.scale.setScalar(SIZE);

    for (const joint of joints.values()) this.sitting.push({ joint, position: joint.position.clone(), quaternion: joint.quaternion.clone(), scale: joint.scale.clone() });
    for (const name of MOVES) {
      const clip = clips.find((each) => each.name === name);
      if (!clip) throw new Error(`the dog cannot ${name}`);
      this.moves[name] = new Movement(clip, joints);
    }
    this.root.add(model);
    this.root.scale.setScalar(SIZE);
  }

  length(move: Move) {
    return this.moves[move].length;
  }

  apply(pose: Pose) {
    for (const { joint, position, quaternion, scale } of this.sitting) {
      joint.position.copy(position);
      joint.quaternion.copy(quaternion);
      joint.scale.copy(scale);
    }
    for (const name of MOVES) {
      const { at, weight } = pose.moves[name];
      if (weight > 0.001) this.moves[name].add(at, weight);
    }
    // The neck takes part of every turn of the head.
    this.neck.quaternion.multiply(turn.setFromEuler(euler.set(pose.pitch * 0.3, pose.yaw * 0.42, pose.roll * 0.25, 'YXZ')));
    this.head.quaternion.multiply(turn.setFromEuler(euler.set(pose.pitch * 0.7, pose.yaw * 0.58, pose.roll * 0.75, 'YXZ')));
    this.ears.forEach((ear, i) => {
      const side = i ? -1 : 1;
      ear.quaternion.multiply(turn.setFromEuler(euler.set(pose.ears * 0.5, 0, side * (Math.abs(pose.ears) * 0.35 + (i ? 0 : pose.twitch)), 'YXZ')));
    });
    for (const eye of this.eyes) eye.quaternion.multiply(turn.setFromEuler(euler.set(-pose.gazeY * 0.07, pose.gazeX * 0.14, 0, 'YXZ')));
  }

  /** The front of one eye, in the room. */
  eye(side: 0 | 1, into: Vector3) {
    return this.eyes[side].localToWorld(into.set(0, 0, 0.014));
  }

  dispose() {
    this.geometries.forEach((geometry) => geometry.dispose());
    this.skinned[0]?.skeleton.dispose();
    this.coat.dispose();
    (this.coat.image as ImageBitmap | undefined)?.close?.();
  }
}
