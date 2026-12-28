/**
 * GLSL ES 3.00 programs for the black-hole information instrument.
 *
 * The scene program ray-marches approximate Schwarzschild null geodesics on a
 * fullscreen quad with velocity-Verlet steps, a thin equatorial accretion disk
 * sampled at plane crossings with procedural turbulence, a photon-sphere ring
 * glow, and a lensed procedural starfield with a faint galactic band. Three
 * small post-processing programs add a half-resolution bloom pass before
 * compositing the frame to the canvas.
 */

export const FULLSCREEN_VERTEX_SHADER = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

export const BLACK_HOLE_SCENE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform float uMass;
uniform float uTilt;
uniform float uAzimuth;
uniform float uCamDist;
uniform float uCenterX;
uniform float uCenterY;
uniform int uSteps;
uniform highp sampler2D uNoise;
uniform vec3 uViewport;
uniform vec3 uAccent;
uniform vec3 uCyan;
uniform vec3 uText;

const float PI = 3.141592653589793;
const float TAU = 6.283185307179586;
const float TAN_HALF_FOV = 0.55;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

vec2 skyUv(vec3 d) {
  float az = atan(d.z, d.x);
  float el = asin(clamp(d.y, -1.0, 1.0));
  return vec2(az / TAU + 0.5, el / PI + 0.5);
}

vec3 starLayer(vec3 d, float cols, float rows, float density, float size, float seed) {
  vec2 uv = skyUv(d);
  vec2 grid = uv * vec2(cols, rows);
  vec2 cell = floor(grid);
  // Wrap the azimuth cell index so the star grid is seamless across atan's branch cut.
  vec2 wrapped = vec2(mod(cell.x, cols), cell.y);
  vec2 f = fract(grid) - 0.5;
  float keep = step(1.0 - density, hash21(wrapped + seed));
  vec2 jitter = (vec2(hash21(wrapped + seed + 7.3), hash21(wrapped + seed + 19.7)) - 0.5) * 0.72;
  float dist = length(f - jitter);
  float point = 1.0 - smoothstep(0.0, size, dist);
  float brightness = 0.32 + 0.68 * hash21(wrapped + seed + 43.1);
  float cool = step(0.86, hash21(wrapped + seed + 91.7));
  float warm = step(0.952, hash21(wrapped + seed + 117.3));
  vec3 tint = mix(uText, uCyan, cool * 0.62);
  tint = mix(tint, uAccent, warm * 0.5);
  return tint * keep * point * brightness;
}

vec3 skyBackground(vec3 d) {
  vec3 stars = vec3(0.0);
  stars += starLayer(d, 240.0, 120.0, 0.22, 0.26, 3.7) * 0.5;
  stars += starLayer(d, 110.0, 55.0, 0.28, 0.22, 17.3) * 0.95;
  stars += starLayer(d, 48.0, 24.0, 0.24, 0.2, 41.1) * 1.5;

  float az = atan(d.z, d.x);
  float el = asin(clamp(d.y, -1.0, 1.0));
  float bandCenter = 0.14 * sin(az + 0.8) + 0.16;
  float bandDelta = (el - bandCenter) / 0.3;
  float band = exp(-bandDelta * bandDelta);
  vec2 nUv = vec2(az / TAU + 0.5, el / PI + 0.5);
  vec3 n1 = texture(uNoise, nUv * vec2(3.0, 2.0) + vec2(0.11, 0.37)).rgb;
  vec3 n2 = texture(uNoise, nUv * vec2(7.0, 4.5) + vec2(0.23, 0.61)).rgb;
  float cloud = smoothstep(0.32, 0.84, n1.r * 0.6 + n1.g * 0.4);
  float dust = 1.0 - smoothstep(0.24, 0.46, n2.b);
  cloud *= 0.35 + 0.65 * dust;
  vec3 nebula = (uCyan * 0.55 + uText * 0.45) * cloud * band * 0.055;
  return stars + nebula;
}

vec4 diskSample(vec3 hitPos, vec3 rayDir, float m, float time) {
  float r = length(hitPos.xz);
  float inner = 3.0 * m;
  float outer = 5.2 * m;
  float f = clamp((r - inner) / (outer - inner), 0.0, 1.0);
  float angle = atan(hitPos.z, hitPos.x);
  float rr = max(r / inner, 1.0);
  float flow = time * 0.16 * pow(rr, -1.5);
  float u = angle / TAU;
  float lr = log(rr);
  vec3 n1 = texture(uNoise, vec2(u + flow, lr * 0.9)).rgb;
  vec3 n2 = texture(uNoise, vec2(u * 0.5 + flow * 0.75 + 0.31, lr * 2.3 + 0.17)).rgb;
  vec3 n3 = texture(uNoise, vec2(u + flow * 1.2 + 0.61, lr * 4.4 + 0.53)).rgb;
  float turbulence = n1.r * 0.45 + n2.g * 0.35 + n3.b * 0.2;
  float filament = smoothstep(0.26, 0.82, turbulence + 0.18 * n3.r);

  float innerEdge = smoothstep(0.0, 0.045, f);
  float outerEdge = 1.0 - smoothstep(0.62, 1.0, f);
  float radial = pow(max(1.0 - f, 0.0001), 1.35);

  vec3 tangent = normalize(vec3(-hitPos.z, 0.0, hitPos.x));
  float approach = dot(tangent, -normalize(rayDir));
  float doppler = clamp(1.0 + 0.45 * approach, 0.55, 1.55);
  float redshift = sqrt(max(0.08, 1.0 - m / max(r, 1.02 * m)));

  float temp = clamp(
    (0.2 + 0.95 * pow(max(1.0 - f, 0.0001), 1.5)) *
      (0.65 + 0.55 * filament) *
      doppler *
      redshift,
    0.0,
    1.5
  );
  vec3 outerCol = mix(uAccent * 0.26, uAccent * 0.68, filament);
  vec3 color = mix(outerCol, uAccent, smoothstep(0.05, 0.4, temp));
  vec3 hotCol = mix(uAccent, uText, 0.72);
  vec3 whiteCol = mix(uText, uCyan, 0.14);
  color = mix(color, hotCol, smoothstep(0.4, 0.78, temp));
  color = mix(color, whiteCol, smoothstep(0.78, 1.2, temp));

  float rimDelta = (f - 0.025) / 0.03;
  float rim = exp(-rimDelta * rimDelta);
  float boost = pow(doppler, 1.8) * mix(0.72, 1.0, redshift);
  float brightness = (0.4 + 0.62 * filament) * (0.48 + 0.62 * radial);
  float shape = innerEdge * outerEdge;
  vec3 emission = color * brightness * boost * 1.55;
  emission += mix(uAccent, uText, 0.55) * rim * 0.85 * boost;
  float alpha = clamp(shape * (0.25 + 0.55 * filament) * 0.8, 0.0, 0.82);
  return vec4(emission * shape, alpha);
}

void main() {
  vec2 p = vec2((vUv.x - uCenterX) * 2.0, (vUv.y - uCenterY) * 2.0);
  float aspect = uRes.x / max(uRes.y, 1.0);
  float camEl = clamp(uTilt, 0.012, 1.5707963);
  float az = uAzimuth;
  vec3 camPos = uCamDist * vec3(
    cos(camEl) * sin(az),
    sin(camEl),
    cos(camEl) * cos(az)
  );
  vec3 forward = normalize(-camPos);
  // Explicit right vector keeps the frame well defined at both 0 and 90 degrees tilt.
  vec3 right = vec3(cos(az), 0.0, -sin(az));
  vec3 up = cross(right, forward);
  vec3 rayDir = normalize(
    forward +
    right * (p.x * aspect * TAN_HALF_FOV) +
    up * (p.y * TAN_HALF_FOV)
  );

  float m = uMass;
  bool hasMass = m > 0.003;
  vec3 pos = camPos;
  vec3 dir = rayDir;
  vec3 angular = cross(pos, dir);
  float h2 = dot(angular, angular);
  float r = length(pos);
  vec3 acc = vec3(0.0);
  if (hasMass) acc = -1.5 * m * h2 * pos / pow(max(r, 0.0001), 5.0);

  bool captured = false;
  float minR = r;
  vec3 diskEmission = vec3(0.0);
  float trans = 1.0;

  for (int i = 0; i < 96; i++) {
    if (i >= uSteps) break;
    if (hasMass && r < m * 1.012) {
      captured = true;
      break;
    }
    if (r > 26.0 && dot(pos, dir) > 0.0) break;

    float dt = clamp(r * 0.085, 0.02, 0.85);
    dt *= mix(0.45, 1.0, smoothstep(1.15 * m, 3.2 * m, r));
    vec3 halfDir = dir + acc * (dt * 0.5);
    vec3 nextPos = pos + halfDir * dt;
    float rNext = length(nextPos);
    vec3 nextAcc = vec3(0.0);
    if (hasMass) {
      nextAcc = -1.5 * m * h2 * nextPos / pow(max(rNext, 0.0001), 5.0);
    }
    vec3 nextDir = halfDir + nextAcc * (dt * 0.5);
    minR = min(minR, rNext);

    if (
      hasMass &&
      ((pos.y > 0.0 && nextPos.y <= 0.0) ||
        (pos.y < 0.0 && nextPos.y >= 0.0))
    ) {
      float denom = abs(pos.y) + abs(nextPos.y);
      float tHit = denom > 1.0e-6 ? abs(pos.y) / denom : 0.0;
      vec3 hitPos = mix(pos, nextPos, tHit);
      float rDisk = length(hitPos.xz);
      if (rDisk > 2.95 * m && rDisk < 5.3 * m) {
        vec3 hitDir = normalize(mix(dir, nextDir, tHit));
        vec4 hit = diskSample(hitPos, hitDir, m, uTime);
        diskEmission += trans * hit.rgb;
        trans *= 1.0 - clamp(hit.a, 0.0, 0.9);
      }
    }

    pos = nextPos;
    dir = nextDir;
    acc = nextAcc;
    r = rNext;
  }

  bool escaped = !captured;
  if (escaped && hasMass && r < 2.05 * m && dot(pos, dir) < 0.0) {
    escaped = false;
  }

  vec3 background = uViewport;
  if (escaped) background += skyBackground(normalize(dir));
  vec3 total = background * trans + diskEmission;

  if (hasMass) {
    float ringDist = (minR - 1.5 * m) / (0.042 * m);
    float haloDist = (minR - 1.5 * m) / (0.2 * m);
    float ring = exp(-ringDist * ringDist) * 1.5 + exp(-haloDist * haloDist) * 0.12;
    total += mix(uText, uAccent, 0.22) * ring;
  }

  fragColor = vec4(total, 1.0);
}`;

export const BRIGHT_EXTRACT_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform highp sampler2D uScene;
uniform vec2 uTexel;
uniform float uThreshold;

void main() {
  vec3 color = vec3(0.0);
  color += texture(uScene, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  color += texture(uScene, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  color += texture(uScene, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
  color += texture(uScene, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  color *= 0.25;
  float luminance = max(color.r, max(color.g, color.b));
  float knee = smoothstep(uThreshold, uThreshold + 0.35, luminance);
  fragColor = vec4(color * knee, 1.0);
}`;

export const BLUR_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform highp sampler2D uSource;
uniform vec2 uDir;

void main() {
  vec3 sum = texture(uSource, vUv).rgb * 0.227027;
  sum += (texture(uSource, vUv + uDir * 1.384615).rgb + texture(uSource, vUv - uDir * 1.384615).rgb) * 0.316216;
  sum += (texture(uSource, vUv + uDir * 3.230769).rgb + texture(uSource, vUv - uDir * 3.230769).rgb) * 0.070270;
  fragColor = vec4(sum, 1.0);
}`;

export const COMPOSITE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform highp sampler2D uScene;
uniform highp sampler2D uBloom;
uniform float uBloomStrength;

void main() {
  vec3 scene = texture(uScene, vUv).rgb;
  vec3 bloom = texture(uBloom, vUv).rgb;
  vec3 color = scene + bloom * uBloomStrength;
  vec2 q = vUv - 0.5;
  float vignette = 1.0 - dot(q, q) * 0.42;
  color *= vignette;
  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;
