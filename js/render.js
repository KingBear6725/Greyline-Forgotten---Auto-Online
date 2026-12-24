'use strict';
// Greyline - WebGL2 renderer. Draws at low resolution with a dithered, limited palette for the pixel look.
(function (G) {
  // Does a lamp hung in a room reach this point? Everywhere in its room (B, D: see G.setRoom), and outside it only what
  // shines through the open doorway in the front wall (E). A light with no room reaches everywhere.
  const ROOM = `uniform vec4 uLB[8]; uniform vec4 uLD[8]; uniform vec4 uLE[8];
float inRoom(vec4 B, vec4 D, vec4 E, vec3 L, vec3 p) {
  if (B.z <= 0.0) return 1.0;
  vec2 a = p.xz - B.xy; vec3 l = vec3(a.x * D.x + a.y * D.y, p.y, -a.x * D.y + a.y * D.x);
  if (abs(l.x) < B.z && abs(l.z) < B.w && l.y > D.z && l.y < D.w) return 1.0;
  if (E.y <= E.x || l.z <= B.w) return 0.0;
  a = L.xz - B.xy; vec3 o = vec3(a.x * D.x + a.y * D.y, L.y, -a.x * D.y + a.y * D.x), q = mix(o, l, (B.w - o.z) / (l.z - o.z));
  return step(E.x, q.x) * step(q.x, E.y) * step(q.y, E.z) * step(D.z - 0.1, q.y);
}`;
  const COMMON = `
precision highp float;
uniform vec3 uFogCol, uSunDir, uGlow;
uniform float uLevels, uSat, uNV, uTherm, uSeed, uDither, uGamma, uFogK;
uniform vec4 uHF;              // fog lying in low ground: density, the height it lies at, how fast it thins above that, how patchy
uniform vec4 uFB;              // fog banks: the camera's x and z, and how far the wind has carried them
uniform float uWall[12];       // how much weather stands off in each of twelve directions round the compass
uniform vec3 uWallCol;
const float BAYER[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
float bayer(vec2 p){ ivec2 i = ivec2(p) & 3; return (BAYER[i.y*4+i.x] + 0.5) / 16.0; }
vec3 grade(vec3 c, float th){
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  if (uTherm > 0.5) { float v = l * 0.5 + 0.035; c = vec3(v * 0.82, v * 0.9, v); }                 // thermal: the world is cold and dim
  else if (uNV > 0.5) {                                                                            // night vision: amplified, green and grainy
    float g = l * 7.0; g = g / (1.0 + g * 0.85);
    g += (fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.07;
    c = vec3(g * 0.2, g, g * 0.28);
  } else c = mix(vec3(l), c, uSat);
  c = pow(max(c, 0.0), vec3(0.5 / uGamma));                 // brightness: lifts the dark end more than the bright
  c = floor(c * uLevels + mix(0.5, th, uDither)) / uLevels;   // colour depth, with or without the dither pattern
  return c * c;
}
vec3 hazeCol(vec3 dir){
  float sd = max(dot(dir, uSunDir), 0.0);
  return uFogCol + uGlow * (pow(sd, 6.0) * 0.35);
}
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
// How much of something at rel (seen from a camera at height camY) is lost to haze, and to fog pooled in low ground.
float fogAmt(vec3 rel, float d, float camY){
  float f = pow(d * uFogK, 1.5);
  if (uHF.x > 0.0) { float k = clamp(rel.y / uHF.z, -3.0, 30.0); float seg = abs(k) < 0.001 ? 1.0 : (1.0 - exp(-k)) / k;
    // the fog lies in banks that drift on the wind, thick in one place and thin in the next
    vec2 bp = (uFB.xy + rel.xz * 0.5 - uFB.zw) / 420.0; float bk = mix(1.0, 0.2 + 1.6 * smoothstep(0.3, 0.8, vn(bp) * 0.65 + vn(bp * 2.7 + 3.1) * 0.35), uHF.w);
    f += uHF.x * bk * d * min(exp(-(camY - uHF.y) / uHF.z), 3.0) * seg; }
  return 1.0 - exp(-f);
}
float wallAt(vec2 dir){ float a = atan(dir.x, -dir.y) / 6.2831853 * 12.0; a = a < 0.0 ? a + 12.0 : a; int i = int(a) % 12; return mix(uWall[i], uWall[(i + 1) % 12], fract(a)); }`;

  const VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aCol;
uniform mat4 uVP; uniform vec3 uCam; uniform float uTime, uWind; uniform vec2 uWindV; uniform vec4 uPush;
out vec3 vRel; out vec4 vCol;
void main(){
  vec3 p = aPos;
  float sw = aCol.a * uWind, ph = uTime * 1.6 + p.x * 0.31 + p.z * 0.23;
  p.x += sw * sin(ph); p.z += sw * cos(ph * 0.83 + 1.3);
  p.xz += uWindV * aCol.a * (0.75 + 0.45 * sin(ph * 0.55 + 0.7));     // bent over the way the wind is blowing, in gusts
  // pushed aside where you walk through it (uPush = your feet x, z, y, and how hard)
  vec2 dq = p.xz - uPush.xy; float dd = length(dq), pk = aCol.a * uPush.w * max(0.0, 1.0 - dd / 1.1) * step(abs(p.y - uPush.z), 2.0);
  p.xz += dq / max(dd, 0.05) * pk * 0.55; p.y -= pk * 0.25;
  vRel = p - uCam; vCol = aCol;
  gl_Position = uVP * vec4(p, 1.0);
}`;

  const FS = `#version 300 es
${COMMON}
in vec3 vRel; in vec4 vCol; out vec4 o;
uniform vec3 uLightDir, uLightCol, uAmbSky, uAmbGround, uCam;
uniform float uUpN, uCover, uCloudSh, uEmis, uNight, uWet, uHeat, uThK, uPuddle, uSnowCov, uDet, uGnd, uTideS; uniform vec4 uFade; uniform vec2 uCloudOff;
// What a building's surface is made of (the material number in its vertex alpha, 8 to 56 out of 255), painted on as
// light and shade: brick courses, boards, corrugated sheet, blockwork, tiles, stone, rough plaster; and on every wall
// weathering streaks running down from the top. Full strength up close, gone by uDet metres.
vec3 surf(float m, vec3 wp, vec3 n, float d) {
  vec3 an = abs(n); bool wall = an.y < 0.7; vec2 uv = wall ? (an.x > an.z ? wp.zy : wp.xy) : wp.xz; float k = 1.0;
  if (m < 1.5) { vec2 q = vec2(uv.x / 0.44 + 0.5 * floor(uv.y / 0.22), uv.y / 0.22), f = fract(q); k = mix(0.88 + 0.22 * h21(floor(q)), 0.7, min(1.0, step(f.x, 0.07) + step(f.y, 0.11))); }
  else if (m < 2.5) { float t = (wall ? uv.y : uv.x) / 0.21, id = floor(t); k = mix(0.84 + 0.2 * h21(vec2(id, 3.0)) + 0.08 * vn(vec2((wall ? uv.x : uv.y) * 1.7, id * 7.0)), 0.58, step(fract(t), 0.08)); }
  else if (m < 3.5) { k = (0.9 + 0.1 * sin(uv.x * 24.0)) * (1.0 - 0.24 * smoothstep(0.55, 0.85, vn(vec2(uv.x * 3.0, uv.y * 0.3)))); }
  else if (m < 4.5) { vec2 q = vec2(uv.x / 0.4 + 0.5 * floor(uv.y / 0.2), uv.y / 0.2), f = fract(q); k = mix(0.93 + 0.1 * h21(floor(q)), 0.78, min(1.0, step(f.x, 0.035) + step(f.y, 0.07))) * (1.0 - 0.16 * smoothstep(0.5, 0.9, vn(uv * 0.7))); }
  else if (m < 5.5) { vec2 q = vec2(uv.x / 0.3 + 0.5 * floor(uv.y / 0.24), uv.y / 0.24), f = fract(q); k = (0.8 + 0.26 * f.y) * (0.9 + 0.14 * h21(floor(q))) * (1.0 - 0.28 * step(abs(f.x - 0.5), 0.035)); }
  else if (m < 6.5) { vec2 q = vec2(uv.x / 0.55 + 0.37 * floor(uv.y / 0.34), uv.y / 0.34), f = fract(q); k = mix(0.82 + 0.3 * h21(floor(q)), 0.66, min(1.0, step(f.x, 0.07) + step(f.y, 0.1))); }
  else { k = 0.88 + 0.14 * vn(uv * 1.3) + 0.07 * vn(uv * 5.3); }
  if (wall) k *= 1.0 - 0.13 * smoothstep(0.6, 0.95, vn(vec2(uv.x * 0.8, uv.y * 0.15)));
  // (0.16) colour that years out here put on: rust blooming through sheet metal, lichen on old roofs, damp moss on stone
  vec3 t = vec3(1.0); float pn = vn(wp.xz * 0.45 + wp.y * 0.3);
  if (m > 2.5 && m < 3.5) t = mix(t, vec3(1.25, 0.82, 0.6), smoothstep(0.55, 0.8, pn) * (wall ? 0.55 + 0.45 * smoothstep(0.4, 0.8, vn(vec2(uv.x * 2.0, uv.y * 0.4))) : 1.0) * 0.75);
  else if (!wall && (m > 4.5 && m < 6.5 || m > 0.5 && m < 1.5)) t = mix(t, vec3(1.05, 1.08, 0.72), smoothstep(0.6, 0.85, vn(wp.xz * 1.6)) * 0.55);
  else if (wall && m > 5.5 && m < 6.5) t = mix(t, vec3(0.82, 0.95, 0.72), smoothstep(0.55, 0.85, vn(uv * vec2(0.9, 0.5))) * 0.5);
  return mix(1.0, k, 1.0 - smoothstep(uDet * 0.55, uDet, d)) * mix(vec3(1.0), t, 1.0 - smoothstep(uDet * 1.6, uDet * 2.6, d));
}
uniform vec4 uLP[8]; uniform vec3 uLC[8]; uniform int uLN;
// Sun (or moon) shadows from the depth map drawn from the light round the camera: buildings, trees, rocks and machines
// shade the ground, each other and the rooms inside. uSMP: on, the offset off the surface (m), how strong, one texel (uv).
uniform highp sampler2DShadow uSM; uniform mat4 uSMM; uniform vec4 uSMP;
float sunShadow(vec3 wp, vec3 n){
  if (uSMP.x < 0.5) return 1.0;
  vec4 s = uSMM * vec4(wp + n * uSMP.y, 1.0); vec3 c = s.xyz * 0.5 + 0.5;
  float edge = max(abs(c.x - 0.5), abs(c.y - 0.5)) * 2.0;
  if (edge > 0.98 || c.z > 1.0) return 1.0;
  float t = uSMP.w;
  float k = texture(uSM, c) * 0.36 + (texture(uSM, c + vec3(t, 0.0, 0.0)) + texture(uSM, c - vec3(t, 0.0, 0.0)) + texture(uSM, c + vec3(0.0, t, 0.0)) + texture(uSM, c - vec3(0.0, t, 0.0))) * 0.16;
  return mix(1.0 - uSMP.z * (1.0 - k), 1.0, smoothstep(0.78, 0.97, edge));
}
${ROOM}
void main(){
  float d = length(vRel);
  float a = clamp((d - uFade.x) / max(uFade.y - uFade.x, 0.001), 0.0, 1.0) * (1.0 - clamp((d - uFade.z) / max(uFade.w - uFade.z, 0.001), 0.0, 1.0));
  float th = bayer(gl_FragCoord.xy);
  if (a <= th) discard;
  vec3 n = normalize(cross(dFdx(vRel), dFdy(vRel)));
  n = normalize(mix(n, vec3(0.0, 1.0, 0.0), uUpN));
  vec3 amb = mix(uAmbGround, uAmbSky, n.y * 0.5 + 0.5);
  // Drifting cloud shadows break up the direct light across the landscape.
  vec2 cq = (vRel.xz + uCam.xz) / 420.0 + uCloudOff * 8.0;
  float cs = smoothstep(uCover - 0.05, uCover + 0.25, vn(cq) * 0.65 + vn(cq * 2.3 + 5.1) * 0.35);
  vec3 wp = vRel + uCam;
  float sh = sunShadow(wp, n);
  vec3 lit = amb * (0.82 + 0.18 * sh) + uLightCol * (1.0 - cs * uCloudSh) * max((dot(n, uLightDir) + 0.3) / 1.3, 0.0) * sh;
  // Nearby lamps, fires and searchlight spots light the ground and walls around them.
  // Snow lies on whatever faces up, patchy at first and then everywhere.
  vec3 base = vCol.rgb * (1.0 - 0.24 * uWet);                      // rain-soaked ground and walls are darker
  // The open ground: patches of drier and lusher grass, worn earth, and close up a fine mottling, so a field is not one flat colour.
  if (uGnd > 0.5) {
    float gk = clamp((base.g - max(base.r, base.b)) * 9.0, 0.0, 1.0);
    float dry = smoothstep(0.55, 0.85, vn(wp.xz / 37.0 + vec2(1.7, -3.1))), lush = smoothstep(0.5, 0.8, vn(wp.xz / 19.0 + vec2(-6.3, 2.2))) * 0.6;
    vec3 tint = vec3(1.0 + 0.13 * dry - 0.12 * lush, 1.0 - 0.03 * dry + 0.02 * lush, 1.0 - 0.2 * dry - 0.05 * lush);
    base *= mix(vec3(1.0), tint, gk);
    float near = 1.0 - smoothstep(25.0, 90.0, d);
    base *= 1.0 + (vn(wp.xz * 0.9) - 0.5) * 0.16 * near + (h21(floor(wp.xz * 3.0)) - 0.5) * 0.07 * near + (vn(wp.xz * 0.07) - 0.5) * 0.12;
    float bare = smoothstep(0.78, 0.9, vn(wp.xz / 11.0 + vec2(4.4, 8.1))) * gk * near;
    base = mix(base, vec3(0.36, 0.3, 0.22) * (0.9 + 0.2 * vn(wp.xz * 2.1)), bare * 0.55);
    // the strand the sea has just left: darker, wet sand, shingle and rock up to the last high water, with a lip of weed at the top
    float wet = (1.0 - gk) * smoothstep(0.42, 0.05, wp.y - (0.08 * vn(wp.xz * 0.6))) * step(uTideS - 0.6, wp.y);
    base *= 1.0 - 0.32 * wet;
    float wrack = (1.0 - gk) * smoothstep(0.08, 0.0, abs(wp.y - 0.4 - 0.1 * vn(wp.xz * 0.3))) * step(0.55, vn(wp.xz * 1.7)) * near;
    base = mix(base, vec3(0.2, 0.19, 0.12), wrack * 0.6);
  }
  if (uEmis > 0.5 && vCol.a > 0.015 && vCol.a < 0.24 && d < uDet * 2.6) base *= surf(floor(vCol.a * 31.875 + 0.5), wp, n, d);
  if (uSnowCov > 0.01) base = mix(base, vec3(0.84, 0.87, 0.92), smoothstep(0.35, 0.8, n.y) * clamp(uSnowCov * 1.7 - vn(wp.xz * 0.5) * 0.7, 0.0, 1.0));
  for (int i = 0; i < 8; i++) {
    if (i >= uLN) break;
    vec3 dl = uLP[i].xyz - wp;
    float q = 1.0 - dot(dl, dl) / (uLP[i].w * uLP[i].w);
    // (a light with its radius written below zero is a flashlight: nothing facing away from it is lit, so not the far side of a wall)
    if (q > 0.0) { float f = dot(n, normalize(dl)); lit += uLC[i] * q * q * (0.45 + 0.55 * max(f, 0.0)) * (uLP[i].w < 0.0 ? smoothstep(-0.02, 0.15, f) : 1.0) * inRoom(uLB[i], uLD[i], uLE[i], uLP[i].xyz, wp); }
  }
  vec3 c = base * lit;
  // Puddles on level ground once it has rained a while: they show the sky and the light.
  if (uPuddle > 0.01 && n.y > 0.965) {
    float pd = smoothstep(0.965, 0.99, n.y) * smoothstep(1.0 - uPuddle * 0.6, 1.08 - uPuddle * 0.6, vn(wp.xz * 0.4) * 0.6 + vn(wp.xz * 1.3 + 9.0) * 0.4);
    vec3 vd = vRel / d, rf = reflect(vd, vec3(0.0, 1.0, 0.0));
    vec3 sky = mix(uFogCol, uAmbSky * 1.6, clamp(rf.y * 1.5, 0.0, 1.0));
    c = mix(c, sky * 0.8 + uLightCol * pow(max(dot(rf, uLightDir), 0.0), 60.0), pd * (0.25 + 0.75 * pow(1.0 - max(-vd.y, 0.0), 3.0)) * 0.8);
  }
  // Glowing parts of buildings: alpha 1 always glows (flames, beacons), alpha 0.5 only after dark (windows, lamps).
  float em = uEmis * (vCol.a > 0.75 ? 1.0 : (vCol.a > 0.25 ? uNight : 0.0));
  c = mix(c, vCol.rgb * 1.7, em);
  // Haze, fog in the hollows, and far country lost behind weather that has not reached you yet.
  float wl = wallAt(vRel.xz) * smoothstep(250.0, 1300.0, d);
  float f = max(fogAmt(vRel, d, uCam.y), wl * 0.92);
  // Through a thermal imager, bodies, engines, fires and lamps glow white-hot, and haze hides much less. Rain and fog
  // (uThK, 0 none to 1 heavy) take the glow out of anything far off. Living and moving things carry how hot they are in
  // their alpha (uHeat); whatever is cold is drawn like the rest of the world.
  if (uTherm > 0.5) {
    f *= 0.3 + 0.5 * uThK; float h = (uHeat > 0.5 ? vCol.a : step(0.5, em)) * (1.0 - f) * exp(-d * uThK * 0.011);
    if (uHeat > 0.5) c = base * lit;
    vec3 cold = grade(mix(c, uFogCol, f * 0.7), th); o = vec4(mix(cold, vec3(1.0, 0.95, 0.84) * (0.9 + 0.1 * n.y), h), 1.0); return;
  }
  c = mix(c, mix(hazeCol(vRel / d), uWallCol, wl * 0.75), f * (1.0 - em * 0.5));
  o = vec4(grade(c, th), 1.0);
}`;

  // Points: glows (added on top, visible from far away) and smoke puffs (dithered).
  const VS_PT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aCol;
uniform mat4 uVP; uniform vec3 uCam; uniform float uFar, uPx, uSize, uMinPx, uMaxPx;
out vec4 vCol; out float vD;
void main(){
  vec3 p = aPos + normalize(uCam - aPos) * 0.45;
  vec4 c = uVP * vec4(p, 1.0);
  vD = c.w;
  if (c.w > uFar * 0.97) c.z = c.w * 0.9996;
  gl_Position = c;
  gl_PointSize = clamp(aCol.a * uSize * uPx / max(c.w, 0.1), uMinPx, uMaxPx);
  vCol = aCol;
}`;
  // Light beams (flashlights, headlights): faint cones of light added over the scene, fading with distance.
  const FS_BEAM = `#version 300 es
precision highp float;
in vec3 vRel; in vec4 vCol; out vec4 o;
void main(){ float d = length(vRel); o = vec4(vCol.rgb * vCol.a * (1.0 - smoothstep(70.0, 240.0, d)) * smoothstep(0.3, 1.5, d), 1.0); }`;
  const FS_GLOW = `#version 300 es
precision highp float;
in vec4 vCol; in float vD; out vec4 o;
uniform vec3 uTint;
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float a = max(0.0, 1.0 - dot(q, q));
  o = vec4(vCol.rgb * uTint * a * a * exp(-vD * 0.00055), 1.0);
}`;
  const FS_SMOKE = `#version 300 es
${COMMON}
in vec4 vCol; in float vD; out vec4 o;
uniform vec3 uSmoke;
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float m = 1.0 - dot(q, q);
  float th = bayer(gl_FragCoord.xy);
  if (m <= 0.0 || vCol.r * min(1.0, m * 1.6) <= th) discard;
  vec3 c = uSmoke * (0.55 + 0.6 * vCol.g) * (0.8 + 0.2 * q.y * -1.0);
  float bl = step(0.4, vCol.b) * step(vCol.b, 0.6);                 // blue near one half marks blood
  c = mix(c, vec3(1.25, 1.08, 0.82) * c, vCol.b * (1.0 - bl));
  c = mix(c, uSmoke * vec3(0.62, 0.06, 0.04) + vec3(0.05, 0.0, 0.0), bl);
  float f = 1.0 - exp(-pow(vD * uFogK, 1.5));
  o = vec4(grade(mix(c, uFogCol, f), th), 1.0);
}`;

  // The sun's depth map: only how far each surface is from the light.
  const VS_SM = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uVP;
void main(){ gl_Position = uVP * vec4(aPos, 1.0); }`;
  const FS_SM = `#version 300 es
precision mediump float;
out vec4 o;
void main(){ o = vec4(1.0); }`;

  // Ground shadows under trees and rocks: multiplies what is already drawn, fading with haze and distance.
  const FS_SHADOW = `#version 300 es
precision highp float;
in vec3 vRel; in vec4 vCol; out vec4 o;
uniform float uFogK, uShadow; uniform vec4 uFade;
void main(){
  float d = length(vRel);
  float f = 1.0 - exp(-pow(d * uFogK, 1.5));
  float fd = 1.0 - clamp((d - uFade.z) / max(uFade.w - uFade.z, 0.001), 0.0, 1.0);
  o = vec4(vec3(1.0 - vCol.a * uShadow * (1.0 - f) * fd), 1.0);
}`;

  // The water: the sea rises and falls in a swell that grows with the depth (see G.Sea, sea.js, which the boats ride on)
  // and boats leave spreading rings. The colour channels carry depth (r, square-rooted over 40 m), murk (g) and whether
  // this is the sea (b); alpha is the old opacity.
  const SEA = `uniform vec4 uSea; uniform vec4 uSW[4]; uniform vec4 uWk[64];
// how far (x) q is from the stretch of a boat's path between wake points i-1 and i, how old the water there is (y),
// and how hard the boat was going (z); z is 0 where i starts a new path or the water there is too old
vec3 wake(vec2 q, int i){ vec4 a = uWk[i - 1], b = uWk[i]; if (b.w <= 0.0 || a.z > 8.0) return vec3(1e4, 0.0, 0.0);
  vec2 e = b.xy - a.xy; float u = dot(q - a.xy, e) / max(dot(e, e), 0.01); if (u < -0.03 || u > 1.03) return vec3(1e4, 0.0, 0.0);
  return vec3(length(q - a.xy - e * u), mix(a.z, b.z, u), b.w); }
float seaAmp(float dep){ return (0.05 + 0.5 * smoothstep(0.4, 8.0, dep) + 0.65 * smoothstep(8.0, 40.0, dep)) * (0.35 + 0.95 * uSea.y); }`;
  const VS_WATER = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aCol;
uniform mat4 uVP; uniform vec3 uCam; uniform float uTide;
${SEA}
out vec3 vRel; out vec4 vCol; out vec3 vSea;
void main(){
  vec3 p = aPos; float sea = step(0.5, aCol.b), dep = max(0.0, aCol.r * aCol.r * 40.0 + uTide * sea), a = 0.0;
  p.y += uTide * sea;                                                // the tide
  if (sea > 0.5 && uSea.z > 0.5) {
    a = seaAmp(dep); float h = 0.0;
    for (int i = 0; i < 4; i++) { if (float(i) >= uSea.z) break; vec4 w = uSW[i]; h += w.w * sin(w.x * p.x + w.y * p.z - w.z * uSea.x); }
    p.y += h * a;
    float wk = 0.0; for (int i = 1; i < 64; i++) { if (float(i) >= uSea.w) break; vec3 s = wake(p.xz, i); float d = (s.x - s.y * (1.5 + 3.5 * s.z)) / (1.0 + s.y * 0.3); wk = max(wk, s.z * 0.2 * exp(-d * d) * exp(-s.y * 0.35)); }
    p.y += wk;
  }
  vRel = p - uCam; vCol = aCol; vSea = vec3(dep, a, sea);
  gl_Position = uVP * vec4(p, 1.0);
}`;

  const FS_WATER = `#version 300 es
${COMMON}
${ROOM}
${SEA}
in vec3 vRel; in vec4 vCol; in vec3 vSea; out vec4 o;
uniform vec3 uLightDir, uLightCol, uAmbSky, uZenith, uCam;
uniform float uTime, uRain, uNight; uniform vec4 uFade;
uniform int uLN; uniform vec4 uLP[8]; uniform vec3 uLC[8];
void main(){
  float d = length(vRel);
  float a = 1.0 - clamp((d - uFade.z) / max(uFade.w - uFade.z, 0.001), 0.0, 1.0);
  float th = bayer(gl_FragCoord.xy);
  if (a <= th) discard;
  vec3 vd = vRel / d;
  vec2 q = vRel.xz + uCam.xz;
  float amp = 0.09 / (1.0 + d * 0.03) * (0.35 + 1.1 * vn(q * 0.07 + uTime * 0.03));
  vec3 n = normalize(vec3(
    (sin(q.x * 0.9 + uTime * 1.3) + sin(q.y * 1.7 - uTime * 1.1 + q.x * 0.6)) * amp, 1.0,
    (sin(q.y * 1.1 - uTime * 0.9) + sin(q.x * 1.5 + uTime * 1.2 - q.y * 0.5)) * amp));
  // Deeper water is darker and more opaque; murky water browner. The shallow edge picks up a pale line.
  float kind = vCol.b * 255.0, inland = (1.0 - vSea.z) * step(kind, 41.0), edge = inland * step(20.0, kind);   // (0.20 colours: chunks.js)
  float dep = vSea.x, murk = inland > 0.5 ? clamp(mod(kind, 25.0) / 15.0, 0.0, 1.0) : vSea.z * vCol.g, t = smoothstep(0.0, 2.6, dep), foam = (1.0 - smoothstep(0.0, 0.55, dep)) * 0.4 * (1.0 - murk * 0.7);
  vec3 base = mix(mix(vec3(72.0, 100.0, 94.0), vec3(34.0, 58.0, 70.0), t), mix(vec3(62.0, 74.0, 48.0), vec3(36.0, 50.0, 36.0), t), murk) / 255.0;
  float al = (125.0 + 105.0 * t) / 255.0;
  // (0.19) Rivers run downhill: the slope of the surface gives the way and the speed. Streaks of ripple and foam are
  // carried along it, quicker and whiter in rapids and down a fall. Lakes lie flat and stay still.
  float sheet = step(85.0, kind) * step(kind, 115.0), pad = step(45.0, kind) * step(kind, 75.0);
  if (vSea.z < 0.5 && pad > 0.5) {
    foam = max(foam, vCol.a * (0.45 + 0.55 * vn(q * 0.7 + vec2(uTime * 0.6, -uTime * 0.4))) * (0.6 + 0.4 * vn(q * 2.1 - uTime * 1.3)));
    al = mix(al, 1.0, vCol.a * 0.6);
  } else if (vSea.z < 0.5) {
    vec3 sn = cross(dFdx(vRel), dFdy(vRel)); sn *= sign(sn.y + 1e-9); sn = normalize(sn);
    float sl = length(sn.xz) / max(sn.y, 0.05), fall = max(sheet, smoothstep(0.7, 1.3, sl) * smoothstep(0.03, 0.12, vCol.r) * (1.0 - edge));   // (not the edge of the water dipping into a dry bank)
    vec2 fv = (vec2(vCol.g, vCol.a) * 255.0 - 128.0) / 127.0; float fs = length(fv);
    if (sheet < 0.5) sl = fs * fs * 0.25;                              // the way it runs, smooth across the squares (chunks.js flowAt)
    if (fall > 0.01) {
      // falling water: streaks pour straight down the face, white, with darker glassy runs between them
      vec2 pd = normalize(vec2(-sn.z, sn.x) + 1e-6); float ac = dot(q, pd), wy = vRel.y + uCam.y;
      float st = vn(vec2(ac * 1.3, (wy + uTime * 7.0) * 0.3)), st2 = vn(vec2(ac * 3.1 + 7.0, (wy + uTime * 9.0) * 0.8));
      foam = max(foam, fall * clamp(0.2 + 1.1 * st * st2 + 0.25 * st2, 0.0, 1.0));
      n = normalize(n + vec3(pd.x, 0.0, pd.y) * (st - 0.5) * 0.6);
      al = mix(al, 0.95, fall);
    } else if (sl > 0.0008) {
      vec2 fd = fv / max(fs, 1e-4), pd = vec2(-fd.y, fd.x);
      float sp = clamp(0.8 + sl * 40.0, 0.8, 8.0), al2 = dot(q, fd), ac = dot(q, pd), rap = smoothstep(0.02, 0.25, sl);
      // (0.21.2) softer: shorter, wider streaks, a gentler ripple and much less foam, so a river reads as moving water, not lines
      float st = vn(vec2(ac * 0.6, (al2 - uTime * sp) * 0.3)), st2 = vn(vec2(ac * 1.6 + 5.0, (al2 - uTime * sp * 1.3) * 0.7));
      n = normalize(n + vec3(pd.x, 0.0, pd.y) * (st - 0.5) * 0.35 + vec3(fd.x, 0.0, fd.y) * (st2 - 0.5) * (0.18 + 0.22 * rap));
      foam = max(foam, (smoothstep(0.66, 0.86, st) * 0.22 + smoothstep(0.58, 0.8, st2) * rap * 0.45) * (1.0 - murk * 0.5) * (0.5 + 0.5 * rap) / (1.0 + d * 0.004));
      al = mix(al, 1.0, rap * 0.35);
    }
  }
  if (vSea.z > 0.5 && uSea.z > 0.5) {
    // the swell tilts the surface; surf rolls in over the shallows and breaks white on the beach and the rocks
    vec2 g = vec2(0.0);
    for (int i = 0; i < 4; i++) { if (float(i) >= uSea.z) break; vec4 w = uSW[i]; g += w.w * cos(w.x * q.x + w.y * q.y - w.z * uSea.x) * w.xy; }
    vec2 ch = vec2(vn(q * 0.09 + uSea.x * 0.11), vn(q.yx * 0.09 - uSea.x * 0.09 + 17.0)) - 0.5;   // irregular chop, so it never reads as a grid
    n = normalize(n - vec3(g.x, 0.0, g.y) * vSea.y + vec3(ch.x, 0.0, ch.y) * (0.12 + 0.25 * uSea.y) / (1.0 + d * 0.01));
    float sw = 0.85 + 0.5 * uSea.y, br = vn(q * 0.045 + vec2(uSea.x * 0.02, 0.0));
    // sd: metres from the shore (the alpha channel). Lines of surf roll in over the last stretch and break on it.
    float sd = vCol.a * 120.0, zone = 16.0 + 30.0 * uSea.y, f = fract(sd * 0.05 + uSea.x * 0.1 + br * 0.7);
    float band = smoothstep(0.74, 0.9, f) * (1.0 - smoothstep(0.9, 0.97, f)) * (1.0 - smoothstep(zone * 0.45, zone, sd)) * smoothstep(0.0, 1.5, sd);
    float wash = (1.0 - smoothstep(0.0, 3.0 + 4.0 * uSea.y, sd)) * (0.6 + 0.4 * sin(uSea.x * 1.1 + q.x * 0.07 + q.y * 0.05));
    wash = max(wash, (1.0 - smoothstep(0.2, 1.0 + uSea.y, dep)) * step(6.0, sd) * 0.7);   // over rocks just under the water
    float spl = 0.55 + 0.45 * vn(q * 0.5 + uSea.x * 0.3);
    foam = max(foam, clamp((band + wash) * sw * spl, 0.0, 1.0));
    // wakes: a ring spreading from each point behind a boat (together they draw the V) and foam churned down the middle
    if (d < 260.0) {
      float wf = 0.0;
      for (int i = 1; i < 64; i++) { if (float(i) >= uSea.w) break; vec3 w = wake(q, i); if (w.z <= 0.0) continue;
        float sp = 1.5 + 3.5 * w.z, rd = (w.x - w.y * sp) / (0.5 + w.y * 0.2), arm = exp(-rd * rd) * exp(-w.y * 0.33) * w.z;
        float mid = exp(-w.x * w.x / (0.6 + w.y * 1.4)) * w.z * max(0.0, 1.0 - w.y / 6.0);
        wf = max(wf, arm * 1.35 + mid * 1.2); }
      foam = max(foam, clamp(wf, 0.0, 1.0) * (0.55 + 0.45 * vn(q * 1.4 + uSea.x * 0.5)));
    }
    // and whitecaps out at sea when it blows
    float cap = smoothstep(0.55, 1.0, uSea.y) * smoothstep(3.0, 12.0, dep) * smoothstep(0.82, 0.95, vn(q * 0.11 + vec2(uSea.x * 0.07, uSea.x * 0.05)));
    foam = max(foam, cap * 0.8);
    al = mix(al, 1.0, foam * 0.8);
  }
  // Rain makes rings: one drop to a patch of water, each ring spreading and fading before the next lands.
  float ring = 0.0;
  if (uRain > 0.02 && d < 70.0) {
    vec2 g = q * 1.5, id = floor(g), ff = fract(g) - 0.5; float h = h21(id), ph = fract(uTime * (0.8 + h * 0.8) + h * 7.0);
    vec2 off = ff - (vec2(h, fract(h * 13.3)) - 0.5) * 0.5; float r = length(off);
    ring = (1.0 - smoothstep(0.0, 0.045, abs(r - ph * 0.4))) * (1.0 - ph) * step(1.0 - uRain * 1.3, fract(h * 5.7)) * (1.0 - d / 70.0);
    n = normalize(n + vec3(off.x, 0.0, off.y) / max(r, 0.01) * ring * 0.5);
  }
  float fres = pow(1.0 - max(dot(-vd, n), 0.0), 3.0);
  vec3 refl = reflect(vd, n);
  vec3 sky = mix(uFogCol, uZenith, clamp(refl.y * 1.4, 0.0, 1.0));
  float spec = pow(max(dot(refl, uLightDir), 0.0), 90.0);
  vec3 lit = uAmbSky * 1.1 + uLightCol * max(uLightDir.y, 0.0) * 0.7;
  vec3 c = mix(base, vec3(0.86, 0.89, 0.87), foam) * lit;
  c = mix(c, sky, (0.22 + 0.6 * fres) * (1.0 - foam * 0.7)) + uLightCol * spec * 0.9 + (uAmbSky + uLightCol * 0.3) * ring * 0.5;
  // After dark the surface still shows: a broad sheen of moonlight, a brighter sky reflection, and the shimmer of any lamp nearby.
  c += uNight * (uZenith * (0.25 + 0.5 * fres) + uLightCol * pow(max(dot(refl, uLightDir), 0.0), 14.0) * 0.6);
  vec3 wp = vRel + uCam;
  for (int i = 0; i < 8; i++) { if (i >= uLN) break; vec3 dl = uLP[i].xyz - wp; float qq = 1.0 - dot(dl.xz, dl.xz) / (uLP[i].w * uLP[i].w * 2.5); if (qq > 0.0) c += uLC[i] * inRoom(uLB[i], uLD[i], uLE[i], uLP[i].xyz, wp) * qq * qq * (0.35 + 0.65 * pow(max(dot(refl, normalize(dl)), 0.0), 8.0)); }
  float wl = wallAt(vRel.xz) * smoothstep(250.0, 1300.0, d);
  float f = max(fogAmt(vRel, d, uCam.y), wl * 0.92);
  c = mix(c, mix(hazeCol(vd), uWallCol, wl * 0.75), f);
  o = vec4(grade(c, th), mix(al, 1.0, clamp(fres * 0.8 + f, 0.0, 1.0)));
}`;

  // Rain, snow and blowing sand: real particles in a box of air that travels with the camera. Each one falls and
  // drifts on the wind, wraps round when it leaves the box, and is hidden where a roof, a tree or the ground is above it.
  const VS_PRE = `#version 300 es
layout(location=0) in vec4 aP;
uniform mat4 uVP; uniform vec3 uCam, uVel, uBox; uniform float uT, uLen, uPt, uWob, uPoints;
uniform highp sampler2D uCov; uniform vec4 uCovO;
out float vA;
void main(){
  float seed = fract(aP.w), end = step(1.5, aP.w);
  vec3 vel = uVel * (0.75 + 0.5 * seed);
  vec3 q = aP.xyz * uBox + vel * uT;
  q.xz += uWob * vec2(sin(uT * 1.3 + seed * 40.0), cos(uT * 1.1 + seed * 27.0));
  vec3 rel = mod(q - uCam, uBox) - uBox * 0.5;
  vec3 p = uCam + rel;
  ivec2 c = ivec2(floor((p.xz - uCovO.xy) / uCovO.z));
  float top = -1e5; int n = int(uCovO.w);
  if (c.x >= 0 && c.y >= 0 && c.x < n && c.y < n) top = texelFetch(uCov, c, 0).r;
  bool hide = p.y < top || (uPoints > 0.5 && end > 0.5);
  p -= normalize(vel) * uLen * end;
  gl_Position = hide ? vec4(2.0, 2.0, 2.0, 1.0) : uVP * vec4(p, 1.0);
  gl_PointSize = clamp(uPt / max(gl_Position.w, 0.3), 1.0, max(1.0, uPt * 0.5));
  vec3 e = abs(rel) / (uBox * 0.5);
  vA = 1.0 - smoothstep(0.75, 1.0, max(e.x, max(e.y, e.z)));
}`;
  const FS_PRE = `#version 300 es
precision highp float;
in float vA; out vec4 o; uniform vec4 uCol;
void main(){ o = vec4(uCol.rgb, uCol.a * vA); }`;

  const VS_SKY = `#version 300 es
out vec2 vN;
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0; vN = p; gl_Position = vec4(p, 0.0, 1.0); }`;

  const FS_SKY = `#version 300 es
${COMMON}
in vec2 vN; out vec4 o;
uniform vec3 uFwd, uRight, uUp, uZenith, uMoonDir, uSunDisc, uCloudCol;
uniform vec2 uTan, uCloudOff; uniform float uStars, uSunVis, uCover, uStorm, uFlash, uMoonPh, uTw, uBow; uniform vec3 uCamP; uniform int uSteps;
// Cloud in the air at a point: a layer from 520 to 1050 m up, ragged underneath and domed on top. The pattern is
// the same one that shades the ground, so each cloud sits over its own shadow.
float cloudD(vec3 p, float cover){
  vec2 q = p.xz / 420.0 + uCloudOff * 8.0;
  float n = vn(q) * 0.65 + vn(q * 2.3 + 5.1) * 0.35 + (vn(q * 5.7 + 2.3) - 0.5) * 0.16;
  float hgt = (p.y - 520.0) / 530.0;
  return max(0.0, n - cover - (1.0 - smoothstep(0.0, 0.14, hgt) * (1.0 - smoothstep(0.35, 1.0, hgt))) * 0.35) * 3.2;
}
float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
void main(){
  vec3 d = normalize(uFwd + uRight * vN.x * uTan.x + uUp * vN.y * uTan.y);
  float y = d.y;
  vec3 hz = hazeCol(d);
  vec3 c = mix(hz, uZenith, pow(clamp(y, 0.0, 1.0), 0.55));
  float sd = max(dot(d, uSunDir), 0.0);
  c += uGlow * pow(sd, 64.0) * 0.5;
  // (0.19) a warm band along the horizon round a low sun, rosy on the far side, and soft rays fanning out from the sun
  float low = smoothstep(-0.14, 0.0, uSunDir.y) * (1.0 - smoothstep(0.06, 0.32, uSunDir.y)) * (1.0 - uStorm);
  if (low > 0.0) {
    float az = dot(normalize(d.xz + vec2(1e-5)), normalize(uSunDir.xz + vec2(1e-5))) * 0.5 + 0.5, hb = exp(-max(y, 0.0) * 7.0);
    c += (vec3(1.0, 0.45, 0.18) * pow(az, 2.5) * 0.34 + vec3(0.55, 0.32, 0.48) * pow(1.0 - az, 2.0) * 0.1) * hb * low;
  }
  if (sd > 0.5) {
    vec3 sr = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)) + vec3(1e-5)), su = cross(sr, uSunDir), sq = d - uSunDir * sd;
    vec2 ca = normalize(vec2(dot(sq, sr), dot(sq, su)) + vec2(1e-6));
    c += uSunDisc * pow(sd, 7.0) * smoothstep(0.45, 0.85, vn(ca * 5.0 + uTw * 0.03)) * 0.13 * uSunVis * (1.0 - uStorm);
  }
  if (y > 0.0) {
    float mk = 0.5 - 0.5 * cos(uMoonPh * 6.2831853);              // how much of the moon is lit: 0 new, 1 full
    if (uStars > 0.0) {
      // the band of the galaxy across the sky, faint and clumped, washed out by a bright moon
      vec3 gn = normalize(vec3(0.35, 0.55, 0.76)); float gb = dot(d, gn), band = exp(-gb * gb / 0.018);
      c += vec3(0.50, 0.55, 0.70) * band * (0.3 + 0.7 * vn(vec2(atan(d.x, d.z) * 9.0, d.y * 18.0))) * uStars * 0.055 * (1.0 - 0.6 * mk) * smoothstep(0.0, 0.3, y);
      float h = h31(floor(d * 230.0));
      c += step(0.9984 - band * 0.0014, h) * uStars * (0.4 + 0.6 * fract(h * 917.0)) * (0.72 + 0.28 * sin(uTw * (2.0 + fract(h * 53.0) * 5.0) + h * 80.0)) * smoothstep(0.0, 0.25, y);
    }
    float md = dot(d, uMoonDir);
    c += vec3(0.55, 0.6, 0.7) * pow(max(md, 0.0), 700.0) * 0.22 * mk * uStars;
    if (md > 0.99965) {
      // the moon's phase: lit on one side, the rest faintly there; a waxing moon is lit on the right
      vec3 mr = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))), mu = cross(mr, uMoonDir), q = d - uMoonDir * md;
      float mx = dot(q, mr) / 0.02646, my = dot(q, mu) / 0.02646, e = sqrt(max(0.0, 1.0 - my * my));
      float lit = step(e * (1.0 - 2.0 * mk), mx * (uMoonPh < 0.5 ? 1.0 : -1.0)), mare = 0.86 + 0.14 * vn(vec2(mx, my) * 2.6 + 4.0);
      c = mix(c, vec3(0.80, 0.82, 0.78) * mix(0.08, mare, lit), uStars * 0.9 + 0.1);
    }
    // a high, thin layer of streaky cloud far above the heavy one
    if (y > 0.02) {
      float tc = (5200.0 - uCamP.y) / y; vec2 pc = (uCamP.xz + d.xz * tc) / vec2(3200.0, 900.0) + uCloudOff * vec2(3.0, 1.2);
      float ci = smoothstep(0.52, 0.86, vn(pc) * 0.6 + vn(pc * vec2(3.1, 5.3) + 7.0) * 0.4) * smoothstep(0.02, 0.25, y) * (1.0 - 0.8 * uStorm) * 0.4;
      c = mix(c, uCloudCol * 1.05 + uGlow * 0.35, ci);
    }
    if (sd > 0.9994) c = mix(c, uSunDisc, uSunVis);
    // March through the cloud layer along the line of sight, lighting each bit of cloud by how much more cloud
    // lies between it and the sun.
    float cov = uCover - 0.22 * wallAt(d.xz);
    float t0 = max((520.0 - uCamP.y) / max(y, 0.012), 0.0), t1 = min((1050.0 - uCamP.y) / max(y, 0.012), 15000.0);
    if (y > 0.012 && t0 < 15000.0) {
      float st = (t1 - t0) / float(uSteps), tr = 1.0, la = 0.0, jit = bayer(gl_FragCoord.xy);
      for (int i = 0; i < 7; i++) {
        if (i >= uSteps || tr < 0.04) break;                       // fewer steps at high resolution; stop once nothing shows through
        vec3 p = uCamP + d * (t0 + st * (float(i) + jit));
        float dn = cloudD(p, cov);
        if (dn > 0.001) {
          float lit = exp(-cloudD(p + uSunDir * 150.0, cov) * 1.6) * (0.55 + 0.45 * smoothstep(520.0, 1050.0, p.y));
          float a = 1.0 - exp(-dn * st * 0.006);
          la += tr * a * lit; tr *= 1.0 - a;
        }
      }
      float cl = 1.0 - tr;
      vec3 cc = mix(uCloudCol * 0.42, uCloudCol * 1.12, cl > 0.001 ? la / cl : 0.0) * (1.0 - 0.45 * uStorm) + uFlash;
      c = mix(c, mix(cc, hz, 1.0 - exp(-t0 * 0.00016)), cl * smoothstep(0.012, 0.09, y));
    }
  }
  // Weather that has not reached you yet hangs under the cloud as a curtain, streaked where it falls hardest.
  float wl = wallAt(d.xz) * (1.0 - smoothstep(0.02, 0.42, y));
  if (wl > 0.01) c = mix(c, uWallCol, wl * 0.85 * (0.72 + 0.28 * vn(vec2(atan(d.x, -d.z) * 30.0, y * 9.0))));
  // (0.19) a rainbow in the spray after rain: 42 degrees round the point opposite the sun, red outside, and a faint
  // second bow outside it with its colors the other way round
  if (uBow > 0.0 && y > -0.03) {
    float ba = acos(clamp(dot(d, -uSunDir), -1.0, 1.0)) * 57.29578, t1 = (ba - 40.6) / 1.9, t2 = (53.6 - ba) / 3.2;
    vec3 bw = vec3(0.0);
    if (t1 > 0.0 && t1 < 1.0) { float h = (1.0 - t1) * 0.78; bw += clamp(abs(fract(h + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0) * sin(t1 * 3.1416); }
    if (t2 > 0.0 && t2 < 1.0) { float h = (1.0 - t2) * 0.78; bw += clamp(abs(fract(h + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0) * sin(t2 * 3.1416) * 0.35; }
    c += bw * uBow * 0.16 * smoothstep(-0.03, 0.06, y) + (ba < 40.6 ? vec3(0.03) * uBow : vec3(0.0));
  }
  // Fog in the hollows hides the foot of the sky when you stand in it.
  if (uHF.x > 0.0) c = mix(c, uFogCol, 1.0 - exp(-uHF.x * min(exp(-(uCamP.y - uHF.y) / uHF.z), 3.0) * uHF.z / max(y, 0.015)));
  o = vec4(grade(c, bayer(gl_FragCoord.xy)), 1.0);
}`;

  function mul(a, b, o) {
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  }

  G.Renderer = class {
    constructor(canvas) {
      this.canvas = canvas;
      // How the picture is drawn: lines of resolution, colour steps, dither, saturation, brightness. Set from the settings.
      this.lines = 270; this.levels = 26; this.dither = 1; this.sat = 0.86; this.gamma = 1; this.aa = !!(G.settings && G.settings.aa);
      const gl = this.gl = canvas.getContext('webgl2', { antialias: this.aa, alpha: false, stencil: true, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL2 is not available in this browser.');
      this.scene = this._prog(VS, FS); this.water = this._prog(VS_WATER, FS_WATER); this.wk = new Float32Array(256); this.beam = this._prog(VS, FS_BEAM); this.sky = this._prog(VS_SKY, FS_SKY);
      this.shadow = this._prog(VS, FS_SHADOW);
      this.smProg = this._prog(VS_SM, FS_SM); this.smM = new Float32Array(16); this.smP = new Float32Array(4); this.smUse = false; this.smFresh = false; this._smSize(1024);
      this.glow = this._prog(VS_PT, FS_GLOW); this.smoke = this._prog(VS_PT, FS_SMOKE); this.pre = this._prog(VS_PRE, FS_PRE);
      this.windAmp = 0.3; this.wet = 0; this.nv = false; this.therm = false; this.push = [0, 0, -1e4, 0];
      // What the weather is doing to the picture, set each frame by the game.
      this.wx3 = { puddle: 0, snowCov: 0, hf: new Float32Array([0, 0, 14, 0]), wall: new Float32Array(12), wallCol: new Float32Array([0.5, 0.53, 0.56]), windV: [0, 0], rain: 0, storm: 0, flash: 0 };
      // Precipitation: a fixed cloud of random points (two ends to each, for streaks), and the cover map that hides them under roofs.
      { const N = this.preN = 7000, a = new Float32Array(N * 8); let s = 12345; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
        for (let i = 0; i < N; i++) { const x = rnd(), y = rnd(), z = rnd(), sd = rnd() * 0.999; a.set([x, y, z, sd, x, y, z, sd + 2], i * 8); }
        this.preVao = gl.createVertexArray(); this.preVbo = gl.createBuffer(); gl.bindVertexArray(this.preVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.preVbo); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); gl.bindVertexArray(null);
        this.covTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.covTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 64, 64, 0, gl.RED, gl.FLOAT, new Float32Array(4096).fill(-1e5));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        this.covO = [0, 0, 0.5, 64]; }
      this.ptVao = gl.createVertexArray(); this.ptVbo = gl.createBuffer();
      gl.bindVertexArray(this.ptVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.ptVbo);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 16, 12);
      gl.bindVertexArray(null);
      this.lights = null;
      this.skyVao = gl.createVertexArray();
      this.cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 62 * Math.PI / 180, near: 0.25, far: 2000,
        vp: new Float32Array(16), fwd: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0], planes: [0, 1, 2, 3, 4, 5].map(() => [0, 0, 0, 0]) };
      this._v = new Float32Array(16); this._p = new Float32Array(16); this._vm = new Float32Array(16);
      this._nb = new Float32Array(32); this._fl = new Float32Array(32); this._fc = new Float32Array(24); this._fc[0] = 0.5; this._fc[1] = 0.5; this._fc[2] = 0.54;
      this.cur = null; this.tris = 0;
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
      this.resize();
    }
    _prog(vs, fs) {
      const gl = this.gl, p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link: ' + gl.getProgramInfoLog(p));
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i), name = info.name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
      return { p, u };
    }
    // The sun's shadow map: a depth picture of everything near the camera, as seen from the light.
    _smSize(n) {
      const gl = this.gl; if (this.smN === n) return; this.smN = n;
      if (this.smTex) { gl.deleteTexture(this.smTex); gl.deleteFramebuffer(this.smFb); }
      const t = this.smTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      const fb = this.smFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null);
      // (cleared once so a scene drawn before the first shadow pass reads "all lit")
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    // Start drawing the shadow map: a square of 2*R metres round (x, z), a little ahead of the camera, facing the light.
    // Returns false when there is no light worth a shadow (night with no moon, or settings off).
    smBegin(env, x, y, z, R, size) {
      if (!(env.shadow > 0.03)) return false;
      const gl = this.gl, L = env.lightDir, M = this.smM, D = 260;
      this._smSize(size);
      const fx = -L[0], fy = -L[1], fz = -L[2];
      let rx = -fz, rz = fx; const rl = Math.hypot(rx, rz); if (rl < 1e-3) { rx = 1; rz = 0; } else { rx /= rl; rz /= rl; }
      const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;               // up = right x forward
      const tex = 2 * R / size;
      // the square only moves in whole texels, so the shadow edges do not crawl as you walk
      const a = Math.round((rx * x + rz * z) / tex) * tex, b = Math.round((ux * x + uy * y + uz * z) / tex) * tex, cz = fx * x + fy * y + fz * z;
      M[0] = rx / R; M[1] = ux / R; M[2] = fx / D; M[3] = 0;
      M[4] = 0; M[5] = uy / R; M[6] = fy / D; M[7] = 0;
      M[8] = rz / R; M[9] = uz / R; M[10] = fz / D; M[11] = 0;
      M[12] = -a / R; M[13] = -b / R; M[14] = -cz / D; M[15] = 1;
      const P = this.smP; P[0] = 1; P[1] = 0.05 + tex * 1.6; P[2] = Math.min(0.92, env.shadow * 2.05); P[3] = 1 / size;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.smFb); gl.viewport(0, 0, size, size);
      gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3.0);
      gl.useProgram(this.smProg.p); this.cur = this.smProg; gl.uniformMatrix4fv(this.smProg.u.uVP, false, M);
      return true;
    }
    smEnd() { const gl = this.gl; gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.smFresh = true; }
    // Internal resolution: this.lines tall (never more than the window), scaled up by the browser.
    resize() {
      const c = this.canvas, h = Math.max(180, Math.min(this.lines, Math.round(window.innerHeight * (window.devicePixelRatio || 1)))), w = Math.max(Math.round(h * 1.18), Math.min(Math.round(h * 2.7), Math.round(h * window.innerWidth / Math.max(1, window.innerHeight))));
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      this.aspect = w / h;
    }
    mesh(mb, idx) {
      const gl = this.gl, vao = gl.createVertexArray(), vbo = gl.createBuffer();
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mb.buf, 0, mb.n * 16), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 16, 12);
      let ibo = null, count = mb.n;
      if (idx) { ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); count = idx.length; }
      gl.bindVertexArray(null);
      return { vao, vbo, ibo, count };
    }
    // Send a changed stretch of a mesh (a door that has swung, a pane that has broken) to the graphics card again.
    patch(m, mb, v0, v1) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, v0 * 16, new Uint8Array(mb.buf, v0 * 16, (v1 - v0) * 16)); }
    free(m) { const gl = this.gl; gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vbo); if (m.ibo) gl.deleteBuffer(m.ibo); }

    // roll > 0 tilts the head to the right (used for leaning). fovDeg is the vertical field of view.
    setCamera(x, y, z, yaw, pitch, far, roll, fovDeg) {
      const c = this.cam; c.x = x; c.y = y; c.z = z; c.yaw = yaw; c.pitch = pitch; c.far = far;
      if (fovDeg) c.fov = fovDeg * Math.PI / 180;
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const f = c.fwd, r = c.right, u = c.up;
      f[0] = sy * cp; f[1] = sp; f[2] = -cy * cp; r[0] = cy; r[1] = 0; r[2] = sy; u[0] = -sy * sp; u[1] = cp; u[2] = cy * sp;
      if (roll) {
        const cr = Math.cos(roll), sr = Math.sin(roll);
        for (let i = 0; i < 3; i++) { const a = r[i], b = u[i]; r[i] = a * cr - b * sr; u[i] = b * cr + a * sr; }
      }
      const v = this._v, p = this._p;
      v[0] = r[0]; v[1] = u[0]; v[2] = -f[0]; v[3] = 0; v[4] = r[1]; v[5] = u[1]; v[6] = -f[1]; v[7] = 0;
      v[8] = r[2]; v[9] = u[2]; v[10] = -f[2]; v[11] = 0;
      v[12] = -(r[0] * x + r[1] * y + r[2] * z); v[13] = -(u[0] * x + u[1] * y + u[2] * z); v[14] = f[0] * x + f[1] * y + f[2] * z; v[15] = 1;
      const t = 1 / Math.tan(c.fov / 2); p.fill(0);
      p[0] = t / this.aspect; p[5] = t; p[10] = (c.far + c.near) / (c.near - c.far); p[11] = -1; p[14] = 2 * c.far * c.near / (c.near - c.far);
      const m = mul(p, v, c.vp), pl = c.planes;
      const row = (i, o) => { o[0] = m[i]; o[1] = m[4 + i]; o[2] = m[8 + i]; o[3] = m[12 + i]; };
      const r0 = [0, 0, 0, 0], r1 = [0, 0, 0, 0], r2 = [0, 0, 0, 0], r3 = [0, 0, 0, 0];
      row(0, r0); row(1, r1); row(2, r2); row(3, r3);
      for (let i = 0; i < 4; i++) {
        pl[0][i] = r3[i] + r0[i]; pl[1][i] = r3[i] - r0[i]; pl[2][i] = r3[i] + r1[i];
        pl[3][i] = r3[i] - r1[i]; pl[4][i] = r3[i] + r2[i]; pl[5][i] = r3[i] - r2[i];
      }
    }

    _common(pr, env) {
      const gl = this.gl, u = pr.u;
      gl.useProgram(pr.p);
      gl.uniform3fv(u.uFogCol, env.fog); gl.uniform3fv(u.uSunDir, env.sunDir); gl.uniform3fv(u.uGlow, env.glow);
      gl.uniform1f(u.uLevels, this.levels); gl.uniform1f(u.uSat, this.sat); gl.uniform1f(u.uDither, this.dither); gl.uniform1f(u.uGamma, this.gamma);
      gl.uniform1f(u.uNV, this.nv ? 1 : 0); gl.uniform1f(u.uTherm, this.therm ? 1 : 0); gl.uniform1f(u.uSeed, (this.time * 61) % 97);
      const X = this.wx3; gl.uniform1f(u.uFogK, this.fogK); if (u.uHF) gl.uniform4fv(u.uHF, X.hf); if (u.uWall) gl.uniform1fv(u.uWall, X.wall); if (u.uWallCol) gl.uniform3fv(u.uWallCol, X.wallCol);
      if (u.uFB) { const fd = X.fbD || (X.fbD = [0, 0]); gl.uniform4f(u.uFB, this.cam.x, this.cam.z, fd[0], fd[1]); }
    }

    // Start a frame: clear and draw the sky.
    begin(env, time, fogK) {
      const gl = this.gl, c = this.cam;
      this.env = env; this.time = time; this.fogK = fogK; this.tris = 0; this.smUse = this.smFresh; this.smFresh = false;
      const vp = this.vp; if (vp) gl.viewport(vp[0], vp[1], vp[2], vp[3]); else gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
      const s = this.sky, u = s.u; this._common(s, env);
      gl.uniform3fv(u.uFwd, c.fwd); gl.uniform3fv(u.uRight, c.right); gl.uniform3fv(u.uUp, c.up);
      const ty = Math.tan(c.fov / 2); gl.uniform2f(u.uTan, ty * this.aspect, ty);
      gl.uniform3fv(u.uZenith, env.zenith); gl.uniform3fv(u.uMoonDir, env.moonDir); gl.uniform3fv(u.uSunDisc, env.sunDisc);
      gl.uniform3fv(u.uCloudCol, env.cloud); gl.uniform1f(u.uStars, env.stars); gl.uniform1f(u.uSunVis, env.sunVis);
      gl.uniform1f(u.uCover, env.cover); gl.uniform2f(u.uCloudOff, time * 0.004, time * 0.0015);
      gl.uniform3f(u.uCamP, c.x, c.y, c.z); gl.uniform1f(u.uStorm, this.wx3.storm); gl.uniform1f(u.uFlash, this.wx3.flash);
      gl.uniform1f(u.uMoonPh, G.moonPh === undefined ? 0.5 : G.moonPh); gl.uniform1f(u.uTw, time % 1000); gl.uniform1f(u.uBow, this.wx3.bow || 0);
      gl.uniform1i(u.uSteps, this.fx === 0 ? 3 : this.canvas.height >= 900 ? 4 : this.canvas.height >= 500 ? 5 : 7);
      gl.bindVertexArray(this.skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    }
    _world(pr) {
      const gl = this.gl, u = pr.u, c = this.cam, env = this.env;
      this._common(pr, env); this.cur = pr;
      gl.uniformMatrix4fv(u.uVP, false, c.vp); gl.uniform3f(u.uCam, c.x, c.y, c.z);
      gl.uniform1f(u.uTime, this.time); gl.uniform1f(u.uFogK, this.fogK);
      gl.uniform3fv(u.uLightDir, env.lightDir); gl.uniform3fv(u.uLightCol, env.light); gl.uniform3fv(u.uAmbSky, env.ambSky);
    }
    sceneBegin() {
      const gl = this.gl, u = this.scene.u; this._world(this.scene);
      gl.uniform3fv(u.uAmbGround, this.env.ambGround); gl.uniform1f(u.uWind, this.windAmp); gl.uniform1f(u.uWet, this.wet);
      gl.uniform1f(u.uCover, this.env.cover); gl.uniform1f(u.uCloudSh, this.env.cloudSh);
      gl.uniform2f(u.uCloudOff, this.time * 0.004, this.time * 0.0015);
      gl.uniform1f(u.uPuddle, this.wx3.puddle); gl.uniform1f(u.uSnowCov, this.wx3.snowCov); gl.uniform2f(u.uWindV, this.wx3.windV[0], this.wx3.windV[1]);
      if (u.uPush) gl.uniform4fv(u.uPush, this.push);
      if (u.uTideS) gl.uniform1f(u.uTideS, G.tide || 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.smTex); gl.uniform1i(u.uSM, 1); gl.activeTexture(gl.TEXTURE0);
      gl.uniformMatrix4fv(u.uSMM, false, this.smM); this.smP[0] = this.smUse ? 1 : 0; gl.uniform4fv(u.uSMP, this.smP);
      const L = this.lights;
      gl.uniform1f(u.uEmis, 0); gl.uniform1f(u.uNight, L ? L.night : 0); gl.uniform1i(u.uLN, L ? L.n : 0);
      if (L && L.n) { gl.uniform4fv(u.uLP, L.lp); gl.uniform3fv(u.uLC, L.lc); gl.uniform4fv(u.uLB, L.lb); gl.uniform4fv(u.uLD, L.ld); gl.uniform4fv(u.uLE, L.le); }
    }
    // Buildings: no wind sway, and vertex alpha means glow instead.
    gnd(on) { const u = this.scene.u; if (u.uGnd) this.gl.uniform1f(u.uGnd, on ? 1 : 0); }
    emis(on) { const gl = this.gl, u = this.scene.u; if (u.uPush) gl.uniform4f(u.uPush, this.push[0], this.push[1], this.push[2], on ? 0 : this.push[3]); gl.uniform1f(u.uEmis, on ? 1 : 0); gl.uniform1f(u.uDet, on ? (this.det || 0) : 0); gl.uniform1f(u.uWind, on ? 0 : this.windAmp); gl.uniform2f(u.uWindV, on ? 0 : this.wx3.windV[0], on ? 0 : this.wx3.windV[1]); }
    // Draw a mesh that is rebuilt every frame (the helicopter, the gun in your hands).
    dyn(mb) {
      if (!mb.n) return;
      const gl = this.gl;
      gl.bindVertexArray(this.ptVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.ptVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mb.buf, 0, mb.n * 16), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, mb.n); this.tris += mb.n / 3;
      gl.bindVertexArray(null);
    }
    // Beams of light: additive cones, drawn after everything solid.
    beams(mb) {
      if (!mb.n) return; const gl = this.gl; this._world(this.beam); gl.uniform1f(this.beam.u.uWind, 0); gl.uniform2f(this.beam.u.uWindV, 0, 0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      this.dyn(mb); gl.disable(gl.BLEND); gl.depthMask(true);
    }
    // Moving objects in the world: lit like buildings, never faded out.
    objBegin() { this.sceneBegin(); this.heat(false); this.fade(-1, 0, 1e8, 1e9, 0); this.emis(true); const gl = this.gl, u = this.scene.u; gl.uniform1f(u.uDet, 0); gl.uniform1f(u.uPuddle, 0); gl.uniform1f(u.uSnowCov, 0); }      // no snow or puddles on people and machines
    objEnd() { this.emis(false); this.heat(false); }
    ditherOn(on) { this.gl.uniform1f(this.scene.u.uDither, on ? this.dither : 0); }
    // For the thermal imager: what is drawn next carries its heat in its vertices' alpha (see G.warm).
    heat(on) { const u = this.scene.u; this.gl.uniform1f(u.uHeat, on ? 1 : 0); this.gl.uniform1f(u.uThK, this.thK || 0); }
    // The first-person gun: its own narrow depth range so it never clips into walls or the near plane.
    viewBegin(fovDeg, nearZ) {
      const gl = this.gl, p = this._p, t = 1 / Math.tan(fovDeg * Math.PI / 360), near = nearZ || 0.03, far = 6;
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.objBegin();
      p.fill(0); p[0] = t / this.aspect; p[5] = t; p[10] = (far + near) / (near - far); p[11] = -1; p[14] = 2 * far * near / (near - far);
      gl.uniformMatrix4fv(this.scene.u.uVP, false, mul(p, this._v, this._vm));
      gl.uniform1f(this.scene.u.uCloudSh, 0);
      // A soft fill light at the eye keeps the weapon readable at dawn, dusk and night.
      const c = this.cam, u = this.scene.u;
      this._fl[0] = c.x; this._fl[1] = c.y + 0.4; this._fl[2] = c.z; this._fl[3] = 4;
      gl.uniform1i(u.uLN, 1); gl.uniform4fv(u.uLP, this._fl); gl.uniform3fv(u.uLC, this._fc); gl.uniform4fv(u.uLB, this._nb);
    }
    viewEnd() { this.emis(false); }
    // The cover map: the height that stops rain at each half-metre round the camera (ground, roof or tree crown).
    setCover(C) {
      const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.covTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, C.n, C.n, gl.RED, gl.FLOAT, C.data);
      this.covO[0] = C.ox; this.covO[1] = C.oz; this.covO[2] = C.cell; this.covO[3] = C.n;
    }
    // One kind of precipitation. o: amount 0..1, vel [x, y, z] m/s, box [w, h, d] m, len (streak length, 0 = dots),
    // pt (dot size at one metre, in pixels), wob (sideways wander), col [r, g, b, a].
    precip(o) {
      const n = Math.min(this.preN, Math.round(this.preN * o.amount)); if (n < 1) return;
      const gl = this.gl, u = this.pre.u, c = this.cam;
      gl.useProgram(this.pre.p); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.uniformMatrix4fv(u.uVP, false, c.vp); gl.uniform3f(u.uCam, c.x, c.y, c.z); gl.uniform3fv(u.uVel, o.vel); gl.uniform3fv(u.uBox, o.box);
      gl.uniform1f(u.uT, this.time % 600); gl.uniform1f(u.uLen, o.len || 0); gl.uniform1f(u.uPt, (o.pt || 1) * this.canvas.height / 270); gl.uniform1f(u.uWob, o.wob || 0); gl.uniform1f(u.uPoints, o.len ? 0 : 1);
      gl.uniform4fv(u.uCol, o.col); gl.uniform4fv(u.uCovO, this.covO);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.covTex); gl.uniform1i(u.uCov, 0);
      gl.bindVertexArray(this.preVao); gl.drawArrays(o.len ? gl.LINES : gl.POINTS, 0, n * 2); gl.bindVertexArray(null);
      gl.disable(gl.BLEND); gl.depthMask(true);
    }
    // Draw a buffer of points: additive glows, or dithered smoke puffs.
    points(mb, smoke) {
      if (!mb.n) return;
      const gl = this.gl, pr = smoke ? this.smoke : this.glow, u = pr.u, c = this.cam;
      if (smoke) { this._common(pr, this.env); gl.uniform3fv(u.uSmoke, this.env.ambSky); gl.uniform1f(u.uFogK, this.fogK); }
      else {
        gl.useProgram(pr.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
        // Night vision blooms lights green; the thermal imager shows them as plain heat.
        if (this.nv && !this.therm) gl.uniform3f(u.uTint, 0.5, 1.6, 0.6); else if (this.therm) gl.uniform3f(u.uTint, 1, 1, 1); else gl.uniform3f(u.uTint, 1, 1, 1);
      }
      gl.uniformMatrix4fv(u.uVP, false, c.vp); gl.uniform3f(u.uCam, c.x, c.y, c.z); gl.uniform1f(u.uFar, c.far);
      gl.uniform1f(u.uPx, this.canvas.height / (2 * Math.tan(c.fov / 2)));
      const k = this.canvas.height / 270;
      gl.uniform1f(u.uSize, smoke ? 24 : 5); gl.uniform1f(u.uMinPx, (smoke ? 1 : 2) * k); gl.uniform1f(u.uMaxPx, 56 * k);
      gl.bindVertexArray(this.ptVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.ptVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mb.buf, 0, mb.n * 16), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.POINTS, 0, mb.n);
      gl.bindVertexArray(null);
      if (!smoke) { gl.disable(gl.BLEND); gl.depthMask(true); }
    }
    shadowBegin() {
      const gl = this.gl, pr = this.shadow, u = pr.u, c = this.cam;
      gl.useProgram(pr.p); this.cur = pr;
      gl.uniformMatrix4fv(u.uVP, false, c.vp); gl.uniform3f(u.uCam, c.x, c.y, c.z);
      gl.uniform1f(u.uTime, this.time); gl.uniform1f(u.uWind, 0); gl.uniform1f(u.uFogK, this.fogK); gl.uniform1f(u.uShadow, this.env.shadow);
      gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO); gl.depthMask(false);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2);
    }
    shadowEnd() { const gl = this.gl; gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.STENCIL_TEST); }
    // Shadows made of many overlapping pieces (a person): darken each pixel once only.
    shadowOnce() { const gl = this.gl; gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.NOTEQUAL, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); }
    waterBegin() {
      const gl = this.gl; this._world(this.water);
      gl.uniform3fv(this.water.u.uZenith, this.env.zenith); gl.uniform1f(this.water.u.uRain, this.wx3.rain);
      { const S = G.Sea, u = this.water.u, nw = S.q ? S.pack(this.wk, this.cam.x, this.cam.z) : 0; gl.uniform4f(u.uSea, S.t, S.rough, S.q ? (S.q > 1 ? 4 : 3) : 0, nw); gl.uniform1f(u.uTide, G.tide || 0); gl.uniform4fv(u.uSW, S.W.flat()); if (nw) gl.uniform4fv(u.uWk, this.wk); }
      { const L = this.lights, u = this.water.u; gl.uniform1f(u.uNight, L ? L.night || 0 : 0); gl.uniform1i(u.uLN, L ? L.n : 0); if (L && L.n) { gl.uniform4fv(u.uLP, L.lp); gl.uniform3fv(u.uLC, L.lc); gl.uniform4fv(u.uLB, L.lb); gl.uniform4fv(u.uLD, L.ld); gl.uniform4fv(u.uLE, L.le); } }
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    }
    waterEnd() { const gl = this.gl; gl.disable(gl.BLEND); gl.depthMask(true); gl.bindVertexArray(null); }
    haze(k) { this.gl.uniform1f(this.cur.u.uFogK, this.fogK * k); }          // the haze over what is drawn next, against the usual
    fade(a, b, c, d, upN) {
      const gl = this.gl, u = this.cur.u;
      gl.uniform4f(u.uFade, a, b, c, d);
      if (u.uUpN) gl.uniform1f(u.uUpN, upN);
    }
    draw(m) {
      const gl = this.gl;
      gl.bindVertexArray(m.vao);
      if (m.ibo) gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0); else gl.drawArrays(gl.TRIANGLES, 0, m.count);
      this.tris += m.count / 3;
    }
  };
})(window.G);
