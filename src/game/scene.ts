import * as THREE from 'three'
import { GameLoop } from './engine'
import { EVENT_MAP, MONTH } from './content'
import { getCurrentDay } from './model'
import { gameStore } from './store'
import type { SceneKind } from './types'

export interface SceneStats {
  fps: number
  calls: number
  triangles: number
  renderer: string
  celebrating?: boolean
  crashActive?: boolean
  chickenScale?: number
  chickenTilt?: number
  heroTapping?: boolean
  heroX?: number
  heroY?: number
}

export interface CoopSceneOptions {
  immersive?: () => boolean
  hideChicken?: boolean
}

export interface CoopScene {
  dispose: () => void
  getStats: () => SceneStats
  attachHeroHotspot: (element: HTMLElement | null) => void
  dragHero: (clientX: number, clientY: number) => void
  tapHero: () => void
}

function mulberry32(seed: number): () => number {
  return () => {
    let t = seed += 0x6D2B79F5
    t = Math.imul(t ^ t >>> 15, t | 1)
    t ^= t + Math.imul(t ^ t >>> 7, t | 61)
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

function material(color: number, roughness = 0.78, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness })
}

function addMesh<G extends THREE.BufferGeometry, M extends THREE.Material>(
  parent: THREE.Object3D,
  geometry: G,
  mat: M,
  position: [number, number, number] = [0, 0, 0],
): THREE.Mesh<G, M> {
  const mesh = new THREE.Mesh(geometry, mat)
  mesh.position.set(...position)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function makeChicken(): THREE.Group {
  const chicken = new THREE.Group()
  const gold = material(0xF4B942)
  const light = material(0xFFD978)
  const red = material(0xE76F51)
  const dark = material(0x183B38, 0.5)
  const orange = material(0xD9822B)
  const body = addMesh(chicken, new THREE.SphereGeometry(0.62, 28, 20), gold, [0, 0.76, 0])
  body.scale.set(1, 1.08, 0.9)
  const breast = addMesh(chicken, new THREE.SphereGeometry(0.42, 24, 16), light, [0, 0.73, 0.35])
  breast.scale.set(0.85, 1.1, 0.55)
  addMesh(chicken, new THREE.SphereGeometry(0.38, 28, 20), gold, [0, 1.37, 0.13])
  for (const side of [-1, 1]) {
    const wing = addMesh(chicken, new THREE.SphereGeometry(0.3, 20, 14), light, [side * 0.53, 0.82, 0])
    wing.name = side < 0 ? 'wing-left' : 'wing-right'
    wing.scale.set(0.4, 0.85, 0.75)
    addMesh(chicken, new THREE.SphereGeometry(0.052, 12, 10), dark, [side * 0.17, 1.45, 0.46])
    addMesh(chicken, new THREE.CylinderGeometry(0.045, 0.055, 0.3, 10), orange, [side * 0.22, 0.18, 0.06])
    const foot = addMesh(chicken, new THREE.BoxGeometry(0.25, 0.055, 0.16), orange, [side * 0.22, 0.035, 0.16])
    foot.rotation.y = side * 0.08
  }
  const beak = addMesh(chicken, new THREE.ConeGeometry(0.14, 0.34, 4), orange, [0, 1.31, 0.55])
  beak.rotation.x = Math.PI / 2
  beak.rotation.y = Math.PI / 4
  for (let i = 0; i < 3; i++) {
    addMesh(chicken, new THREE.SphereGeometry(0.11 - i * 0.012, 14, 10), red, [0, 1.72 + Math.sin(i) * 0.025, -0.09 + i * 0.12])
  }
  const wattle = addMesh(chicken, new THREE.SphereGeometry(0.105, 14, 10), red, [0, 1.12, 0.39])
  wattle.scale.set(0.8, 1.2, 0.65)
  for (let i = 0; i < 3; i++) {
    const tail = addMesh(chicken, new THREE.ConeGeometry(0.18, 0.62, 8), i === 1 ? light : gold, [(i - 1) * 0.22, 1.02 + Math.abs(i - 1) * 0.05, -0.5])
    tail.rotation.x = -0.75
    tail.rotation.z = (i - 1) * 0.3
  }
  return chicken
}

function makeCoop(): THREE.Group {
  const coop = new THREE.Group()
  const wood = material(0xA8603C)
  const trim = material(0xF4D58D)
  const roof = material(0x2F6D62)
  const dark = material(0x24443F)
  addMesh(coop, new THREE.BoxGeometry(1.9, 1.25, 1.45), wood, [0, 0.75, 0])
  const roofMesh = addMesh(coop, new THREE.ConeGeometry(1.55, 0.85, 4), roof, [0, 1.72, 0])
  roofMesh.rotation.y = Math.PI / 4
  addMesh(coop, new THREE.BoxGeometry(0.58, 0.82, 0.08), dark, [0, 0.53, 0.765])
  addMesh(coop, new THREE.TorusGeometry(0.39, 0.055, 10, 24, Math.PI), trim, [0, 0.94, 0.82]).rotation.z = Math.PI
  for (const side of [-1, 1]) {
    addMesh(coop, new THREE.BoxGeometry(0.12, 1.4, 0.12), trim, [side * 0.86, 0.76, 0.73])
  }
  for (let i = 0; i < 5; i++) {
    addMesh(coop, new THREE.BoxGeometry(0.09, 0.62, 0.09), trim, [-1.65 + i * 0.38, 0.32, 0.9])
  }
  addMesh(coop, new THREE.BoxGeometry(1.65, 0.08, 0.08), trim, [-0.88, 0.48, 0.9])
  return coop
}

function makeWeasel(): THREE.Group {
  const weasel = new THREE.Group()
  const fur = material(0xD9822B)
  const cream = material(0xF7D6A0)
  const dark = material(0x243B38)
  const body = addMesh(weasel, new THREE.SphereGeometry(0.38, 20, 14), fur, [0, 0.45, 0])
  body.scale.set(0.8, 0.85, 1.35)
  addMesh(weasel, new THREE.SphereGeometry(0.29, 20, 14), fur, [0, 0.77, 0.4])
  const muzzle = addMesh(weasel, new THREE.SphereGeometry(0.18, 16, 12), cream, [0, 0.69, 0.62])
  muzzle.scale.set(0.8, 0.65, 0.9)
  for (const side of [-1, 1]) {
    addMesh(weasel, new THREE.ConeGeometry(0.12, 0.3, 8), fur, [side * 0.18, 1.02, 0.33])
    addMesh(weasel, new THREE.SphereGeometry(0.038, 10, 8), dark, [side * 0.13, 0.82, 0.63])
  }
  const tail = addMesh(weasel, new THREE.ConeGeometry(0.21, 1.05, 12), fur, [0, 0.57, -0.65])
  tail.rotation.x = -1.05
  return weasel
}

function makeEventProps(): Record<SceneKind, THREE.Group> {
  const groups = {} as Record<SceneKind, THREE.Group>
  const kinds: SceneKind[] = ['home', 'upgrade', 'rent', 'stand', 'concert', 'storage', 'coat', 'cup', 'fixed', 'summary']
  for (const kind of kinds) groups[kind] = new THREE.Group()
  const paper = material(0xF8F4E8)
  const coral = material(0xE76F51)
  const teal = material(0x2F6D62)
  const gold = material(0xF4B942)
  const dark = material(0x24443F)

  addMesh(groups.upgrade, new THREE.CylinderGeometry(0.28, 0.22, 0.65, 20), paper, [0, 0.36, 0])
  addMesh(groups.upgrade, new THREE.CylinderGeometry(0.3, 0.3, 0.07, 20), coral, [0, 0.72, 0])
  const straw = addMesh(groups.upgrade, new THREE.CylinderGeometry(0.025, 0.025, 0.55, 8), teal, [0.12, 1.0, 0])
  straw.rotation.z = -0.18

  const phone = addMesh(groups.stand, new THREE.BoxGeometry(0.55, 0.85, 0.07), dark, [0, 0.68, 0])
  phone.rotation.x = -0.18
  const screen = addMesh(groups.stand, new THREE.BoxGeometry(0.46, 0.7, 0.075), teal, [0, 0.68, 0.01])
  screen.rotation.x = -0.18
  addMesh(groups.stand, new THREE.BoxGeometry(0.7, 0.08, 0.5), gold, [0, 0.1, 0])

  const ticket = addMesh(groups.concert, new THREE.BoxGeometry(1.05, 0.55, 0.07), coral, [0, 0.45, 0])
  ticket.rotation.z = -0.12
  addMesh(groups.concert, new THREE.TorusGeometry(0.17, 0.035, 10, 24), gold, [0, 0.45, 0.08])
  addMesh(groups.concert, new THREE.BoxGeometry(0.055, 0.3, 0.09), gold, [0, 0.45, 0.08]).rotation.z = -0.5

  addMesh(groups.storage, new THREE.BoxGeometry(0.9, 0.65, 0.75), teal, [0, 0.36, 0])
  addMesh(groups.storage, new THREE.BoxGeometry(0.98, 0.1, 0.82), gold, [0, 0.73, 0])
  addMesh(groups.coat, new THREE.CylinderGeometry(0.035, 0.035, 1.45, 10), dark, [0, 0.75, 0])
  addMesh(groups.coat, new THREE.BoxGeometry(1.25, 0.06, 0.06), dark, [0, 1.42, 0])
  const coat = addMesh(groups.coat, new THREE.ConeGeometry(0.48, 1.05, 4), coral, [0, 0.82, 0.05])
  coat.rotation.y = Math.PI / 4
  addMesh(groups.cup, new THREE.CylinderGeometry(0.25, 0.3, 0.78, 20), teal, [0, 0.43, 0])
  addMesh(groups.cup, new THREE.TorusGeometry(0.25, 0.055, 10, 20), gold, [0.27, 0.47, 0]).rotation.y = Math.PI / 2
  addMesh(groups.rent, new THREE.BoxGeometry(0.95, 0.65, 0.12), paper, [0, 0.4, 0])
  addMesh(groups.rent, new THREE.BoxGeometry(0.55, 0.09, 0.14), coral, [0, 0.48, 0.01])
  addMesh(groups.fixed, new THREE.CylinderGeometry(0.36, 0.36, 0.18, 24), teal, [0, 0.15, 0])
  addMesh(groups.fixed, new THREE.TorusGeometry(0.22, 0.05, 10, 24), gold, [0, 0.28, 0]).rotation.x = Math.PI / 2
  return groups
}

export function createCoopScene(canvas: HTMLCanvasElement, options: CoopSceneOptions = {}): CoopScene {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08

  const scene = new THREE.Scene()
  const background = new THREE.Color(0xDDEBE4)
  scene.background = background
  const fog = new THREE.Fog(0xDDEBE4, 14, 28)
  scene.fog = fog

  const camera = new THREE.OrthographicCamera(-6, 6, 5, -5, 0.1, 80)
  camera.position.set(7.6, 6.4, 9.2)
  camera.lookAt(0, 0.65, 0)

  scene.add(new THREE.HemisphereLight(0xEAF7F0, 0x56736B, 2.2))
  const sun = new THREE.DirectionalLight(0xFFF1D2, 3.4)
  sun.position.set(5, 9, 6)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.camera.left = -7
  sun.shadow.camera.right = 7
  sun.shadow.camera.top = 7
  sun.shadow.camera.bottom = -7
  sun.shadow.bias = -0.0004
  scene.add(sun)
  const rim = new THREE.DirectionalLight(0x8BC9BD, 1.25)
  rim.position.set(-6, 4, -4)
  scene.add(rim)

  const world = new THREE.Group()
  world.rotation.y = -0.18
  scene.add(world)
  const environment = new THREE.Group()
  world.add(environment)
  addMesh(environment, new THREE.CylinderGeometry(4.7, 4.95, 0.45, 64), material(0x78A98C), [0, -0.25, 0])
  addMesh(environment, new THREE.CylinderGeometry(4.4, 4.55, 0.18, 64), material(0xA8C8A4), [0, 0.02, 0])

  const path: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>[] = []
  for (let i = 0; i < MONTH.days; i++) {
    const angle = -Math.PI / 2 + (i / (MONTH.days - 1)) * Math.PI * 2.05
    const radius = 3.25 + Math.sin(i * 0.72) * 0.18
    const node = addMesh(
      environment,
      new THREE.CylinderGeometry(i % 7 === 0 ? 0.17 : 0.115, i % 7 === 0 ? 0.17 : 0.115, 0.08, 16),
      material(0xD7DFC9),
      [Math.cos(angle) * radius, 0.16, Math.sin(angle) * radius],
    )
    path.push(node)
  }

  const coop = makeCoop()
  coop.position.set(-1.25, 0.12, -0.75)
  coop.rotation.y = 0.16
  environment.add(coop)

  const chicken = makeChicken()
  chicken.position.set(0.75, 0.14, 1.25)
  chicken.rotation.y = -0.1
  chicken.visible = !options.hideChicken
  world.add(chicken)
  const wingLeft = chicken.getObjectByName('wing-left')!
  const wingRight = chicken.getObjectByName('wing-right')!
  const impactMaterial = new THREE.MeshBasicMaterial({ color: 0xE76F51, transparent: true, opacity: 0 })
  const impactRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 8, 36), impactMaterial)
  impactRing.rotation.x = Math.PI / 2
  impactRing.position.set(0.75, 0.18, 1.25)
  impactRing.visible = false
  world.add(impactRing)

  const nest = new THREE.Group()
  addMesh(nest, new THREE.TorusGeometry(0.5, 0.13, 10, 30), material(0xB9854D), [0, 0.16, 0]).rotation.x = Math.PI / 2
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2
    const egg = addMesh(nest, new THREE.SphereGeometry(0.18, 18, 14), material(0xF8F4E8), [Math.cos(angle) * 0.22, 0.31, Math.sin(angle) * 0.22])
    egg.scale.set(0.85, 1.18, 0.85)
  }
  nest.position.set(-0.5, 0.05, 1.65)
  environment.add(nest)

  const weasel = makeWeasel()
  weasel.position.set(1.8, 0.12, 0.35)
  weasel.rotation.y = -0.55
  weasel.visible = false
  world.add(weasel)

  const props = makeEventProps()
  for (const group of Object.values(props)) {
    group.position.set(1.55, 0.18, -1.35)
    group.visible = false
    world.add(group)
  }

  const rng = mulberry32(20261201)
  const trees = new THREE.Group()
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2 + 0.25
    const radius = 3.85 + rng() * 0.35
    const tree = new THREE.Group()
    addMesh(tree, new THREE.CylinderGeometry(0.09, 0.13, 0.7, 8), material(0x8B6244), [0, 0.36, 0])
    addMesh(tree, new THREE.ConeGeometry(0.48 + rng() * 0.12, 1.25, 10), material(i % 2 ? 0x3E7B67 : 0x4F8A6D), [0, 1.18, 0])
    tree.position.set(Math.cos(angle) * radius, 0.05, Math.sin(angle) * radius)
    tree.scale.setScalar(0.72 + rng() * 0.25)
    trees.add(tree)
  }
  environment.add(trees)

  const dustGeometry = new THREE.BufferGeometry()
  const dustPositions = new Float32Array(42 * 3)
  for (let i = 0; i < 42; i++) {
    dustPositions[i * 3] = (rng() - 0.5) * 9
    dustPositions[i * 3 + 1] = 0.5 + rng() * 4
    dustPositions[i * 3 + 2] = (rng() - 0.5) * 8
  }
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3))
  const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ color: 0xFFF3C4, size: 0.055, transparent: true, opacity: 0.72 }))
  scene.add(dust)

  const confettiGeometry = new THREE.BufferGeometry()
  const confettiPositions = new Float32Array(48 * 3)
  const confettiSeeds = new Float32Array(48 * 3)
  for (let i = 0; i < 48; i++) {
    confettiSeeds[i * 3] = (rng() - 0.5) * 5
    confettiSeeds[i * 3 + 1] = 0.6 + rng() * 3
    confettiSeeds[i * 3 + 2] = (rng() - 0.5) * 4
  }
  confettiGeometry.setAttribute('position', new THREE.BufferAttribute(confettiPositions, 3))
  const confetti = new THREE.Points(confettiGeometry, new THREE.PointsMaterial({ color: 0xF4B942, size: 0.12, transparent: true, opacity: 0.9 }))
  confetti.visible = false
  scene.add(confetti)

  let lastSnapshot = gameStore.getSnapshot()
  let lastExternalImmersive = options.immersive?.() ?? false
  let lastDay = -1
  let pulse = 0
  let celebrationTime = 0
  let lastCelebrationKey = ''
  let crashActive = false
  let crashTime = 0
  let elapsed = 0
  let frames = 0
  let fps = 60
  let fpsStarted = performance.now()
  let sceneKind: SceneKind = 'home'
  let immersiveMode = false
  const targetBackground = new THREE.Color(0xDDEBE4)
  const heroRaycaster = new THREE.Raycaster()
  const heroPoint = new THREE.Vector3()
  const heroWorld = new THREE.Vector3()
  const heroCurrent = new THREE.Vector2(0.64, -0.46)
  const heroTarget = new THREE.Vector2(0.64, -0.46)
  const heroRng = mulberry32(20261202)
  let hotspot: HTMLElement | null = null
  let heroRoamTimer = 0
  let heroLastInteraction = 0
  let heroTapTime = 0
  let lastImmersiveMode = false

  const positionHero = (): void => {
    if (!immersiveMode) {
      world.position.set(0, 0, 0)
      return
    }
    if (!lastImmersiveMode) {
      lastImmersiveMode = true
      heroCurrent.set(0.64, -0.46)
      heroTarget.copy(heroCurrent)
      heroLastInteraction = elapsed
    }
    if (crashActive) heroTarget.set(0.06, -0.42)
    else if (elapsed - heroLastInteraction > 2.2) {
      heroRoamTimer += GameLoop.STEP
      if (heroRoamTimer > 1.7) {
        heroRoamTimer = 0
        heroTarget.set(-0.68 + heroRng() * 1.36, -0.66 + heroRng() * 0.44)
      }
    }
    heroCurrent.lerp(heroTarget, reducedMotion ? 1 : 0.075)
    heroRaycaster.setFromCamera(heroCurrent, camera)
    const ray = heroRaycaster.ray
    const distance = (0.14 - ray.origin.y) / ray.direction.y
    const point = ray.at(distance, heroPoint)
    world.position.set(point.x - 0.75, 0, point.z - 1.25)
  }

  const heroScreen = (): { x: number; y: number; size: number } => {
    const rect = canvas.getBoundingClientRect()
    chicken.getWorldPosition(heroWorld)
    heroWorld.project(camera)
    const x = rect.left + (heroWorld.x + 1) * 0.5 * rect.width
    const y = rect.top + (1 - heroWorld.y) * 0.5 * rect.height
    return { x, y, size: rect.width < 600 ? 72 : 88 }
  }

  const updateHotspot = (): void => {
    if (!hotspot) return
    const hero = heroScreen()
    hotspot.style.width = `${hero.size}px`
    hotspot.style.height = `${hero.size}px`
    hotspot.style.transform = `translate3d(${hero.x - hero.size / 2}px, ${hero.y - hero.size / 2}px, 0)`
  }

  const attachHeroHotspot = (element: HTMLElement | null): void => {
    hotspot = element
    if (hotspot) updateHotspot()
  }

  const dragHero = (clientX: number, clientY: number): void => {
    if (!immersiveMode) return
    const rect = canvas.getBoundingClientRect()
    heroTarget.set(
      Math.max(-0.72, Math.min(0.72, ((clientX - rect.left) / rect.width) * 2 - 1)),
      Math.max(-0.72, Math.min(0.58, 1 - ((clientY - rect.top) / rect.height) * 2)),
    )
    heroLastInteraction = elapsed
    heroRoamTimer = 0
  }

  const tapHero = (): void => {
    if (!immersiveMode) return
    heroTapTime = 0.85
    heroLastInteraction = elapsed
    heroRoamTimer = 0
  }

  const sync = (): void => {
    const snapshot = gameStore.getSnapshot()
    const branch = snapshot.branches.find((item) => item.id === snapshot.activeBranchId)
    const day = branch ? getCurrentDay(branch) : 1
    if (day !== lastDay) {
      lastDay = day
      path.forEach((node, index) => {
        const nodeDay = index + 1
        const color = nodeDay < day ? 0x2F6D62 : nodeDay === day ? 0xF4B942 : 0xD7DFC9
        node.material.color.setHex(color)
        node.material.emissive.setHex(nodeDay === day ? 0x5B3B00 : 0x000000)
        node.material.emissiveIntensity = nodeDay === day ? 0.28 : 0
        node.scale.setScalar(nodeDay === day ? 1.55 : 1)
      })
    }
    let nextKind: SceneKind = 'home'
    const currentEvent = gameStore.getNextEvent()
    if (['event', 'product-detail', 'battle'].includes(snapshot.screen) && currentEvent) nextKind = currentEvent.scene
    if (snapshot.screen === 'feedback' && snapshot.feedback) {
      nextKind = EVENT_MAP.get(snapshot.feedback.eventId)?.scene ?? 'home'
    }
    if (snapshot.screen === 'settlement' || snapshot.screen === 'replay' || snapshot.screen === 'compare') nextKind = 'summary'
    if (nextKind !== sceneKind) {
      sceneKind = nextKind
      pulse = 1
      for (const [kind, group] of Object.entries(props)) {
        group.visible = kind === sceneKind
        group.rotation.set(0, 0, 0)
        group.position.y = 0.18
      }
      weasel.visible = sceneKind === 'coat'
      targetBackground.setHex(sceneKind === 'coat' ? 0xF2DFD0 : sceneKind === 'concert' ? 0xDCE4EE : sceneKind === 'summary' ? 0xDCEBDC : 0xDDEBE4)
    }
    const feedbackEvent = snapshot.feedback ? EVENT_MAP.get(snapshot.feedback.eventId) : null
    immersiveMode = options.immersive?.() ?? Boolean(
      (snapshot.screen === 'event' && currentEvent?.kind === 'optional')
      || (snapshot.screen === 'feedback' && feedbackEvent?.kind === 'optional')
      || (['product-detail', 'battle'].includes(snapshot.screen) && currentEvent?.kind === 'optional')
      || (branch?.ending === 'crash' && snapshot.screen === 'settlement'),
    )
    if (!immersiveMode) lastImmersiveMode = false
    environment.visible = !immersiveMode
    scene.background = immersiveMode ? null : background
    scene.fog = immersiveMode ? null : fog
    const isDouble = branch?.ending === 'double' && ['settlement', 'compare'].includes(snapshot.screen)
    const purchaseCelebration = snapshot.screen === 'feedback' && Boolean(snapshot.feedback && snapshot.feedback.amount < 0 && EVENT_MAP.get(snapshot.feedback.eventId)?.kind === 'optional')
    const celebrationKey = purchaseCelebration && snapshot.feedback ? `${snapshot.feedback.branchId}/${snapshot.feedback.eventId}/${snapshot.feedback.optionId}` : ''
    if (celebrationKey && celebrationKey !== lastCelebrationKey) {
      lastCelebrationKey = celebrationKey
      celebrationTime = 1.45
    }
    const nextCrash = branch?.ending === 'crash' && snapshot.screen === 'settlement'
    if (nextCrash && !crashActive) crashTime = 0
    crashActive = Boolean(nextCrash)
    impactRing.visible = crashActive
    if (crashActive) targetBackground.setHex(0xE7DCD4)
    confetti.visible = Boolean(isDouble || purchaseCelebration)
  }

  const resize = (): void => {
    const width = Math.max(1, canvas.clientWidth)
    const height = Math.max(1, canvas.clientHeight)
    const aspect = width / height
    const viewHeight = aspect < 1 ? 10.8 : 8.7
    camera.left = -viewHeight * aspect / 2
    camera.right = viewHeight * aspect / 2
    camera.top = viewHeight / 2
    camera.bottom = -viewHeight / 2
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)
  resize()

  const loop = new GameLoop({
    update: (dt) => {
      const externalImmersive = options.immersive?.()
      if (gameStore.getSnapshot() !== lastSnapshot || (externalImmersive !== undefined && externalImmersive !== lastExternalImmersive)) {
        lastSnapshot = gameStore.getSnapshot()
        if (externalImmersive !== undefined) lastExternalImmersive = externalImmersive
        sync()
      }
      elapsed += dt
      pulse = Math.max(0, pulse - dt * 2.4)
      background.lerp(targetBackground, 0.035)
      if (crashActive) {
        celebrationTime = 0
        if (!reducedMotion) crashTime = Math.min(1, crashTime + dt / 1.15)
        const progress = reducedMotion ? 1 : crashTime
        const eased = 1 - Math.pow(1 - progress, 3)
        const hop = !reducedMotion && progress < 0.28 ? Math.sin(progress / 0.28 * Math.PI) * 0.32 : 0
        chicken.scale.setScalar(1 - eased * 0.46)
        chicken.rotation.x = eased * 1.38
        chicken.rotation.z = eased * 0.08
        chicken.position.y = 0.14 + hop
        wingLeft.rotation.z = -eased * 0.85
        wingRight.rotation.z = eased * 0.85
        impactMaterial.opacity = reducedMotion ? 0 : Math.max(0, 0.58 * (1 - progress))
        impactRing.scale.setScalar(0.65 + progress * 1.65)
      } else {
        chicken.scale.setScalar(1)
        chicken.rotation.x = 0
        impactMaterial.opacity = 0
        if (!reducedMotion) {
          celebrationTime = Math.max(0, celebrationTime - dt)
          heroTapTime = Math.max(0, heroTapTime - dt)
          const tapPulse = heroTapTime > 0 ? Math.sin(((0.85 - heroTapTime) / 0.85) * Math.PI) : 0
          const celebrating = celebrationTime > 0
          const celebrationJump = celebrating
            ? Math.abs(Math.sin((1.45 - celebrationTime) * Math.PI * 3.1)) * 0.42 * Math.min(1, celebrationTime * 2)
            : 0
          const roamX = immersiveMode ? Math.sin(elapsed * 0.55) * 0.34 : 0
          const roamZ = immersiveMode ? Math.cos(elapsed * 0.42) * 0.24 : 0
          chicken.position.x = 0.75 + roamX
          chicken.position.z = 1.25 + roamZ
          chicken.scale.setScalar(1 + tapPulse * 0.08)
          chicken.position.y = 0.14 + Math.sin(elapsed * 2.2) * 0.045 + Math.sin(pulse * Math.PI) * 0.18 + celebrationJump + tapPulse * 0.18
          chicken.rotation.z = Math.sin(elapsed * 1.35) * 0.035 + (celebrating ? Math.sin(elapsed * 16) * 0.09 : 0) + tapPulse * Math.sin(elapsed * 34) * 0.09
          wingLeft.rotation.z = celebrating || heroTapTime > 0 ? -0.25 - Math.abs(Math.sin(elapsed * (celebrating ? 24 : 34))) * (celebrating ? 0.95 : 1.05) : 0
          wingRight.rotation.z = celebrating || heroTapTime > 0 ? 0.25 + Math.abs(Math.sin(elapsed * (celebrating ? 24 : 34))) * (celebrating ? 0.95 : 1.05) : 0
          const activeProp = props[sceneKind]
          if (activeProp.visible && celebrating) {
            activeProp.position.y = 0.18 + Math.abs(Math.sin(elapsed * 8)) * 0.2
            activeProp.rotation.y = Math.sin(elapsed * 5) * 0.18
          } else {
            activeProp.position.y = 0.18
            activeProp.rotation.y = 0
          }
          nest.rotation.y = Math.sin(elapsed * 0.55) * 0.05
          weasel.rotation.z = Math.sin(elapsed * 3.2) * 0.04
          world.rotation.y = immersiveMode ? 0 : -0.18 + Math.sin(elapsed * 0.22) * 0.025
          dust.rotation.y += dt * 0.018
        } else {
          celebrationTime = 0
          chicken.position.y = 0.14
          chicken.rotation.z = 0
          wingLeft.rotation.z = 0
          wingRight.rotation.z = 0
        }
      }
      const targetZoom = crashActive ? 0.92 : celebrationTime > 0 ? 1.09 : 1
      camera.zoom = reducedMotion ? targetZoom : camera.zoom + (targetZoom - camera.zoom) * 0.08
      camera.updateProjectionMatrix()
      positionHero()
      updateHotspot()
      if (confetti.visible) {
        for (let i = 0; i < 48; i++) {
          const base = i * 3
          const fall = (elapsed * (0.55 + (i % 5) * 0.07) + confettiSeeds[base + 1]) % 3.6
          confettiPositions[base] = confettiSeeds[base] + Math.sin(elapsed + i) * 0.18
          confettiPositions[base + 1] = 4.2 - fall
          confettiPositions[base + 2] = confettiSeeds[base + 2]
        }
        confettiGeometry.attributes.position.needsUpdate = true
      }
    },
    render: () => {
      renderer.render(scene, camera)
      frames++
      const now = performance.now()
      if (now - fpsStarted >= 1000) {
        fps = Math.round(frames * 1000 / (now - fpsStarted))
        frames = 0
        fpsStarted = now
      }
      window.__GAME_READY__ = true
    },
  })
  const onVisibility = (): void => {
    if (document.hidden) loop.stop()
    else loop.start()
  }
  document.addEventListener('visibilitychange', onVisibility)
  loop.start()
  sync()

  const gl = renderer.getContext()
  const extension = gl.getExtension('WEBGL_debug_renderer_info')
  const rendererName = extension ? String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)) : 'WebGL renderer unavailable'

  return {
    attachHeroHotspot,
    dragHero,
    tapHero,
    getStats: () => ({
      fps, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, renderer: rendererName,
      celebrating: celebrationTime > 0, crashActive,
      chickenScale: chicken.scale.x, chickenTilt: chicken.rotation.x,
      heroTapping: heroTapTime > 0,
      heroX: heroScreen().x, heroY: heroScreen().y,
    }),
    dispose: () => {
      attachHeroHotspot(null)
      loop.stop()
      document.removeEventListener('visibilitychange', onVisibility)
      resizeObserver.disconnect()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
          object.geometry.dispose()
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          materials.forEach((item) => item.dispose())
        }
      })
      renderer.dispose()
      window.__GAME_READY__ = false
    },
  }
}
