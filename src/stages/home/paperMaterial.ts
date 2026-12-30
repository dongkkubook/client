// 홈의 종이 재질: 그림 위에 그림자를 갈색으로 얹는다. ADR-01에 맞춰 독립 ShaderMaterial로 쓴다.
// 그림자 계산만 three.js가 공개한 셰이더 조각(#include)을 빌려 쓴다.
import { Color, DoubleSide, LinearSRGBColorSpace, ShaderMaterial, type Texture, UniformsLib, UniformsUtils } from 'three'

/** 잠근 물건을 흐리게 할 때 섞는 종이색과 그 정도 (투명도 50%를 색으로 옮긴 값) */
export const WASH = '#F6EBD6'
export const WASH_MIX = 0.5

export type PaperOptions = {
  /** 투명한 곳이 없는 면 */
  solid?: boolean
  /** 그림자가 진 정도 */
  sh?: number
  /** 면 전체를 어둡게 하는 정도 */
  dark?: number
  /** 그림이 없을 때 칠하는 색 */
  color?: string
  /** 겹친 면보다 뒤에 있는 것으로 본다 */
  back?: boolean
}

// 이 무대는 그림의 색을 바꾸지 않고 그대로 그린다. 전역 색 관리는 다른 three.js 무대와 함께 쓰므로 끄지 않고,
// 색마다 변환하지 않을 값이라고 알려 준다
export const raw = (hex: string) => new Color().setStyle(hex, LinearSRGBColorSpace)

const vertexShader = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec2 vPaperUv;

void main() {
  vPaperUv = uv;
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
}
`

const fragmentShader = /* glsl */ `
#include <common>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform sampler2D uMap;
uniform bool uHasMap;
uniform vec3 uColor;
uniform vec3 uShadowTint;
uniform float uShadow;
uniform float uDark;
uniform vec3 uWash;
uniform float uFade;
varying vec2 vPaperUv;

void main() {
  vec4 paper = uHasMap ? texture2D(uMap, vPaperUv) : vec4(uColor, 1.0);
#ifndef SOLID
  if (paper.a < 0.04) discard;
#endif
  vec3 color = mix(paper.rgb, uShadowTint, uDark);
#ifndef NO_SHADOW
  color = mix(color, uShadowTint, uShadow * (1.0 - getShadowMask()));
#endif
  gl_FragColor = vec4(mix(color, uWash, uFade), paper.a);
}
`

export function createPaperMaterial(map: Texture | null, o: PaperOptions = {}) {
  const material = new ShaderMaterial({
    // 필요 없는 면에서는 투명 검사와 그림자 계산을 뺀다. 투명 검사가 있으면 GPU가 가려진 곳을 미리 건너뛰지 못한다
    defines: { SOLID: !!o.solid, NO_SHADOW: o.sh === 0 },
    vertexShader,
    fragmentShader,
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.lights),
      uMap: { value: map },
      uHasMap: { value: !!map },
      uColor: { value: raw(o.color ?? '#ffffff') },
      uShadowTint: { value: new Color(0.306, 0.22, 0.141) },
      uShadow: { value: o.sh ?? 0.34 },
      uDark: { value: o.dark ?? 0 },
      uWash: { value: raw(WASH) },
      uFade: { value: 0 },
    },
    // 그림자를 받으려면 조명 값이 있어야 한다
    lights: true,
    transparent: !o.solid,
    side: DoubleSide,
    shadowSide: DoubleSide,
  })
  if (o.back) {
    material.polygonOffset = true
    material.polygonOffsetUnits = 26000
  }
  return material
}

/** 아직 열지 않은 물건을 종이색으로 흐리게 한다 */
export const fadePaper = (material: ShaderMaterial) => {
  material.uniforms.uFade.value = WASH_MIX
}
