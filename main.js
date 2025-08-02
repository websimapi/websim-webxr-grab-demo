import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { loadAudio, isPinched } from './utils.js';

let camera, scene, renderer;
const controllers = [];
const grabbableObjects = [];
let grabSound, releaseSound;
let audioListener;

init();

async function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x444444);

  camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 20);
  camera.position.set(0, 1.6, 0);

  audioListener = new THREE.AudioListener();
  camera.add(audioListener);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.xr.enabled = true;
  document.body.appendChild(renderer.domElement);
  
  window.addEventListener('resize', onWindowResize, false);

  const light = new THREE.HemisphereLight(0xffffff, 0xbbbbff, 3);
  light.position.set(0.5, 1, 0.25);
  scene.add(light);
  
  const floorGeometry = new THREE.PlaneGeometry(4, 4);
  const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 1.0, metalness: 0.0 });
  const floor = new THREE.Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  scene.add(new THREE.GridHelper(4, 8, 0x000000, 0x000000));

  const geometry = new THREE.BoxGeometry(0.2, 0.2, 0.2);
  const material = new THREE.MeshStandardMaterial({
    color: 0x00ff00,
    roughness: 0.7,
    metalness: 0.0
  });
  const cube = new THREE.Mesh(geometry, material);
  cube.position.set(0, 1.5, -0.8);
  cube.userData.isGrabbable = true;
  cube.userData.originalColor = new THREE.Color(0x00ff00);
  cube.userData.highlightColor = new THREE.Color(0xffff00);
  cube.userData.grabbedColor = new THREE.Color(0xffa500);
  scene.add(cube);
  grabbableObjects.push(cube);
  
  setupXR();

  [grabSound, releaseSound] = await Promise.all([
    loadAudio('grab.mp3', audioListener),
    loadAudio('release.mp3', audioListener)
  ]);
  
  document.body.appendChild(VRButton.createButton(renderer));
  renderer.setAnimationLoop(render);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function setupXR() {
  const ctrlFactory = new XRControllerModelFactory();
  const handFactory = new XRHandModelFactory();

  for (let i = 0; i < 2; i++) {
    const controller = renderer.xr.getController(i);
    scene.add(controller);

    const grip = renderer.xr.getControllerGrip(i);
    grip.add(ctrlFactory.createControllerModel(grip));
    scene.add(grip);

    const hand = renderer.xr.getHand(i);
    hand.add(handFactory.createHandModel(hand));
    scene.add(hand);

    const controllerData = {
        grip: grip,
        hand: hand,
        input: controller,
        isHolding: false,
        heldObject: null,
        wasPinched: false,
    };
    controllers.push(controllerData);

    controller.addEventListener('selectstart', () => onGrab(controllerData));
    controller.addEventListener('selectend', () => onRelease(controllerData));
  }
}

function handlePinch(controllerData) {
    const pinched = isPinched(controllerData.hand);
    if (pinched && !controllerData.wasPinched) {
        onGrab(controllerData);
    }
    if (!pinched && controllerData.wasPinched) {
        onRelease(controllerData);
    }
    controllerData.wasPinched = pinched;
}

function onGrab(controllerData) {
    if (controllerData.isHolding) return;

    const grabber = controllerData.hand.joints['index-finger-tip'] ? controllerData.hand : controllerData.grip;
    const closestObject = findClosestGrabbable(grabber.position);

    if (closestObject) {
        if (grabSound && !grabSound.isPlaying) grabSound.play();
        closestObject.mesh.material.color.copy(closestObject.mesh.userData.grabbedColor);
        grabber.attach(closestObject.mesh);
        controllerData.isHolding = true;
        controllerData.heldObject = closestObject.mesh;
    }
}

function onRelease(controllerData) {
    if (controllerData.isHolding && controllerData.heldObject) {
        if (releaseSound && !releaseSound.isPlaying) releaseSound.play();
        const obj = controllerData.heldObject;
        scene.attach(obj);
        obj.material.color.copy(obj.userData.originalColor);

        controllerData.isHolding = false;
        controllerData.heldObject = null;
    }
}

function findClosestGrabbable(position) {
    let closest = null;
    let min_dist = Infinity;

    for (const obj of grabbableObjects) {
        const dist = position.distanceTo(obj.position);
        if (dist < 0.15) { // Grab radius
            if (dist < min_dist) {
                min_dist = dist;
                closest = {mesh: obj, dist: dist};
            }
        }
    }
    return closest;
}

function updateHighlights() {
    const allGrabbers = controllers.map(c => c.hand.joints['index-finger-tip'] ? c.hand : c.grip);
    
    for (const obj of grabbableObjects) {
        if (controllers.some(c => c.heldObject === obj)) continue;

        let highlighted = false;
        for (const grabber of allGrabbers) {
            const controllerData = controllers.find(c => (c.hand === grabber || c.grip === grabber));
            if (!controllerData.isHolding && grabber.position.distanceTo(obj.position) < 0.15) {
                obj.material.color.copy(obj.userData.highlightColor);
                highlighted = true;
                break;
            }
        }
        if (!highlighted) {
             obj.material.color.copy(obj.userData.originalColor);
        }
    }
}

function render() {
  controllers.forEach(handlePinch);
  updateHighlights();
  renderer.render(scene, camera);
}