// Neon glow for the studio (the approved gameplay mock-up, sheet 13).
// The picture is drawn exactly as before; then a copy of it is taken, everything bright and
// colourful in it (neon tubes, bulbs, shots, flames, screens) is blurred, and the blur is added
// back on top. Lit toys and pale surfaces stay crisp, and with the glow off nothing else changes.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

// What glows: brightness is the strongest colour channel (so saturated pink, purple and blue count
// as bright, which a plain luminance test misses), and colourful light glows more than white.
const HIGH_PASS = /* glsl */`
uniform sampler2D tDiffuse;
uniform float luminosityThreshold;
uniform float smoothWidth;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float sat = mx > 0.0 ? (mx - mn) / mx : 0.0;
  float a = smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, mx) * mix(WHITE_WEIGHT, 1.0, smoothstep(0.2, 0.65, sat));
  gl_FragColor = vec4(c * a, 1.0);
}`;

const DIR_X = new THREE.Vector2(1, 0), DIR_Y = new THREE.Vector2(0, 1);

/** The stock bloom, fed from a copy of the screen and added straight back onto the screen. */
class ScreenBloom extends UnrealBloomPass {
  apply(renderer: THREE.WebGLRenderer, source: THREE.Texture) {
    const p = this as any;
    renderer.getClearColor(p._oldClearColor);
    const oldAlpha = renderer.getClearAlpha(), oldAuto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setClearColor(p.clearColor, 0);

    p.highPassUniforms.tDiffuse.value = source;
    p.highPassUniforms.luminosityThreshold.value = this.threshold;
    p.fsQuad.material = p.materialHighPassFilter;
    renderer.setRenderTarget(p.renderTargetBright);
    renderer.clear();
    p.fsQuad.render(renderer);

    let input = p.renderTargetBright;
    for (let i = 0; i < p.nMips; i++) {
      const blur = p.separableBlurMaterials[i];
      p.fsQuad.material = blur;
      blur.uniforms.colorTexture.value = input.texture;
      blur.uniforms.direction.value = DIR_X;
      renderer.setRenderTarget(p.renderTargetsHorizontal[i]);
      renderer.clear();
      p.fsQuad.render(renderer);
      blur.uniforms.colorTexture.value = p.renderTargetsHorizontal[i].texture;
      blur.uniforms.direction.value = DIR_Y;
      renderer.setRenderTarget(p.renderTargetsVertical[i]);
      renderer.clear();
      p.fsQuad.render(renderer);
      input = p.renderTargetsVertical[i];
    }

    p.fsQuad.material = p.compositeMaterial;
    p.compositeMaterial.uniforms.bloomStrength.value = this.strength;
    p.compositeMaterial.uniforms.bloomRadius.value = this.radius;
    p.compositeMaterial.uniforms.bloomTintColors.value = p.bloomTintColors;
    renderer.setRenderTarget(p.renderTargetsHorizontal[0]);
    renderer.clear();
    p.fsQuad.render(renderer);

    p.fsQuad.material = p.blendMaterial;
    p.copyUniforms.tDiffuse.value = p.renderTargetsHorizontal[0].texture;
    renderer.setRenderTarget(null);
    p.fsQuad.render(renderer);

    renderer.setClearColor(p._oldClearColor, oldAlpha);
    renderer.autoClear = oldAuto;
  }
}

export class Glow {
  private bloom: ScreenBloom;
  private copy: THREE.FramebufferTexture | null = null;
  private size = new THREE.Vector2();
  /** 1 = glow worked out at half the picture's resolution, 0.5 = at a quarter (Medium graphics). */
  detail = 1;

  /** Throws where the device cannot draw into the buffers the glow needs. */
  constructor(private renderer: THREE.WebGLRenderer) {
    if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) throw new Error('no float colour buffers');
    this.bloom = new ScreenBloom(new THREE.Vector2(4, 4), 0.7, 0.3, 0.78);
    const hp = this.bloom.materialHighPassFilter;
    hp.fragmentShader = HIGH_PASS;
    hp.defines = { WHITE_WEIGHT: '0.3' };
    hp.uniforms.smoothWidth.value = 0.15;
    hp.needsUpdate = true;
  }

  /** Strength of the glow, how far it spreads (0..1), and how bright a pixel must be to glow. */
  tune(strength: number, radius: number, threshold: number) { this.bloom.strength = strength; this.bloom.radius = radius; this.bloom.threshold = threshold; }

  /** Call straight after the picture has been drawn to the screen. */
  render() {
    const r = this.renderer;
    r.getDrawingBufferSize(this.size);
    const w = this.size.x, h = this.size.y;
    if (!this.copy || this.copy.image.width !== w || this.copy.image.height !== h) {
      this.copy?.dispose();
      this.copy = new THREE.FramebufferTexture(w, h);
      this.copy.minFilter = this.copy.magFilter = THREE.LinearFilter;
      this.bloom.setSize(w * this.detail, h * this.detail);
    }
    r.copyFramebufferToTexture(this.copy);
    this.bloom.apply(r, this.copy);
  }

  /** Forces the buffers to be rebuilt (after `detail` changes). */
  reset() { this.copy?.dispose(); this.copy = null; }
}
