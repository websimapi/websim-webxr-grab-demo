import * as THREE from 'three';

// Pinch detection logic
export function isPinched(hand) {
  const thumbTip = hand.joints['thumb-tip'];
  const indexTip = hand.joints['index-finger-tip'];
  if (!thumbTip || !indexTip) return false;
  return thumbTip.position.distanceTo(indexTip.position) < 0.02;
}

// WebAudio API for sound effects
export async function loadAudio(url, listener) {
  const sound = new THREE.PositionalAudio(listener);
  const audioLoader = new THREE.AudioLoader();
  const buffer = await audioLoader.loadAsync(url);
  sound.setBuffer(buffer);
  return sound;
}

