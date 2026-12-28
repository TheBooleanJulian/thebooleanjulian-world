import type { Object3D } from 'three';

/** Loads a car body made in Blender, for CarModel.wear(). The loader is fetched only when this is called. */
export async function loadShell(url = '/models/aldis.glb'): Promise<Object3D> {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); return (await new GLTFLoader().loadAsync(url)).scene;
}
