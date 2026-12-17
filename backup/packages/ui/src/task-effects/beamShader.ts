// Adapted from WhiteBr1ck/agy-powertools lib/native-ui.js (e15d4ce), MIT, see AGY-LICENSE.txt.
const BEAM_VERT_SRC = "attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}";
const BEAM_FRAG_SRC = `
  precision highp float;
  const float PI = 3.14159265359;
  uniform vec2 u_res;
  uniform float u_dpr;
  uniform vec2 u_size;
  uniform float u_pad;
  uniform float u_radius;
  uniform float u_phase;
  uniform float u_arc;
  uniform float u_glow;
  uniform float u_thickness;
  uniform float u_intensity;
  uniform float u_fade;
  uniform float u_dark;
  uniform vec4 u_colors[8];
  uniform int u_count;
  float sdRoundedBox(vec2 p, vec2 hs, float r) {
    vec2 q = abs(p) - (hs - r);
    return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;
  }
  float perimeterParam(vec2 p, vec2 hs, float r) {
    vec2 ih = max(hs - r, vec2(0.0));
    float q = PI * r * 0.5;
    float L = 4.0 * ih.x + 4.0 * ih.y + 4.0 * q;
    float baseBL = ih.y + q + 2.0 * ih.x;
    float baseL = baseBL + q;
    float baseTL = baseL + 2.0 * ih.y;
    float baseTR = baseTL + q + 2.0 * ih.x;
    vec2 ap = abs(p);
    float s;
    if (ap.x > ih.x && ap.y > ih.y) {
      vec2 v = ap - ih;
      float ang = atan(v.y, v.x);
      if (p.x >= 0.0 && p.y >= 0.0) s = ih.y + r * ang;
      else if (p.x < 0.0 && p.y >= 0.0) s = baseBL + r * (PI * 0.5 - ang);
      else if (p.x < 0.0) s = baseTL + r * ang;
      else s = baseTR + r * (PI * 0.5 - ang);
    } else if ((hs.x - ap.x) < (hs.y - ap.y)) {
      if (p.x >= 0.0) s = p.y >= 0.0 ? p.y : L + p.y;
      else s = baseL + (ih.y - p.y);
    } else {
      if (p.y >= 0.0) s = ih.y + q + (ih.x - p.x);
      else s = baseTL + q + (p.x + ih.x);
    }
    return fract(s / max(L, 0.001));
  }
  vec4 getColor(int idx) {
    if (idx <= 0) return u_colors[0];
    if (idx == 1) return u_colors[1];
    if (idx == 2) return u_colors[2];
    if (idx == 3) return u_colors[3];
    if (idx == 4) return u_colors[4];
    if (idx == 5) return u_colors[5];
    if (idx == 6) return u_colors[6];
    return u_colors[7];
  }
  vec4 samplePalette(float t) {
    if (u_count <= 1) return u_colors[0];
    float x = clamp(t, 0.0, 1.0) * float(u_count - 1);
    int i = int(floor(x));
    if (i > u_count - 2) i = u_count - 2;
    float f = x - float(i);
    return mix(getColor(i), getColor(i + 1), f);
  }
  vec2 boundaryPoint(float s, vec2 hs, float r) {
    vec2 ih = max(hs - r, vec2(0.0));
    float q = PI * r * 0.5;
    float L = 4.0 * ih.x + 4.0 * ih.y + 4.0 * q;
    float rr = max(r, 0.001);
    s = s - L * floor(s / max(L, 0.001));
    float l = ih.y;
    if (s < l) return vec2(hs.x, s); s -= l;
    l = q; if (s < l) { float a = s / rr; return vec2(ih.x, ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
    l = 2.0 * ih.x; if (s < l) return vec2(ih.x - s, hs.y); s -= l;
    l = q; if (s < l) { float a = PI * 0.5 + s / rr; return vec2(-ih.x, ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
    l = 2.0 * ih.y; if (s < l) return vec2(-hs.x, ih.y - s); s -= l;
    l = q; if (s < l) { float a = PI + s / rr; return vec2(-ih.x, -ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
    l = 2.0 * ih.x; if (s < l) return vec2(-ih.x + s, -hs.y); s -= l;
    l = q; if (s < l) { float a = PI * 1.5 + s / rr; return vec2(ih.x, -ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
    return vec2(hs.x, -ih.y + s);
  }
  vec4 orbitGlowBlobs(vec2 p, float absSd, vec2 hs, float r, float sigmaBase) {
    vec2 ih = max(hs - r, vec2(0.0));
    float q = PI * r * 0.5;
    float L = 4.0 * ih.x + 4.0 * ih.y + 4.0 * q;
    float delta = u_arc * L / 48.0;
    float sigmaN = max(sigmaBase, 0.5);
    float sigmaT = max(sigmaN, 0.72 * delta);
    if (absSd > 3.0 * sigmaN) return vec4(0.0);
    float inv2t2 = 0.5 / (sigmaT * sigmaT);
    float inv2n2 = 0.5 / (sigmaN * sigmaN);
    float norm = delta / (sigmaT * 2.50663);
    float start = 1.0 - u_arc;
    vec4 acc = vec4(0.0);
    float dn2 = absSd * absSd;
    for (int k = 0; k < 48; k++) {
      float t = (float(k) + 0.5) / 48.0;
      float sp = fract(start + t * u_arc + u_phase);
      vec2 pt = boundaryPoint(sp * L, hs, r);
      vec2 dv = p - pt;
      float d2 = dot(dv, dv);
      float dt2 = max(0.0, d2 - dn2);
      float g = exp(-(dt2 * inv2t2 + dn2 * inv2n2));
      if (g < 0.003) continue;
      float bell = pow(sin(PI * t), 1.6);
      vec4 c4 = samplePalette(t);
      float v = g * norm * bell * clamp(c4.a, 0.0, 1.0);
      acc += vec4(c4.rgb * v, v);
    }
    return acc;
  }
  void main() {
    if (u_fade <= 0.001) { gl_FragColor = vec4(0.0); return; }
    vec2 pos = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_dpr;
    vec2 hs = u_size * 0.5;
    float r = min(u_radius, min(hs.x, hs.y));
    vec2 p = pos - (vec2(u_pad) + hs);
    float thickness = clamp(u_thickness, 0.25, 2.0);
    float sd = sdRoundedBox(p, hs, r);
    if (sd > u_pad) { gl_FragColor = vec4(0.0); return; }
    float distIn = max(0.0, -sd);
    float outsideFade = min(max(u_pad - 0.4, 0.5), 4.4 * thickness);
    float outsideMask = 1.0 - smoothstep(0.0, outsideFade, max(0.0, sd));
    float insideMask = smoothstep(min(u_pad, 2.4 * thickness), -0.4 * thickness, sd);
    vec4 acc = vec4(0.0);
    float aParam = perimeterParam(p, hs, r);
    float tt = (fract(aParam - u_phase) - (1.0 - u_arc)) / u_arc;
    if (tt >= 0.0) {
      float profile = pow(sin(PI * clamp(tt, 0.0, 1.0)), 1.2);
      float crispBoost = mix(1.12, 1.0, u_dark);
      float crispInner = 0.45 * thickness;
      float crispOuter = max(crispInner + 0.55, 2.05 * thickness);
      float crisp = crispBoost * (1.0 - smoothstep(crispInner, crispOuter, abs(sd))) * smoothstep(max(0.75, 2.1 * thickness), -0.2 * thickness, sd);
      float haloWt = mix(0.46, 0.62, u_dark);
      float halo = haloWt * exp(-distIn / max(u_glow * 0.14, 0.25)) * outsideMask;
      vec4 c4 = samplePalette(tt);
      float w = (crisp + halo) * profile * clamp(c4.a, 0.0, 1.0);
      acc += vec4(c4.rgb * w, w);
    }
    vec4 blobs = orbitGlowBlobs(p, abs(sd), hs, r, max(u_glow, 0.001) * 0.72);
    float blobGain = mix(0.32, 0.54, u_dark) * max(insideMask, 0.24 * outsideMask);
    acc += blobGain * blobs;
    float total = acc.a;
    if (total <= 0.0001) { gl_FragColor = vec4(0.0); return; }
    vec3 rgb = acc.rgb / total;
    float alpha = clamp(total * u_intensity * u_fade, 0.0, 1.0);
    gl_FragColor = vec4(rgb * alpha, alpha);
  }
`;
export function initBeamGl(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;
  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, BEAM_VERT_SRC);
  const fs = compile(gl.FRAGMENT_SHADER, BEAM_FRAG_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  const buf = gl.createBuffer();
  if (!buf) {
    gl.deleteProgram(prog);
    return null;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.useProgram(prog);
  const u = (name: string) => gl.getUniformLocation(prog, name);
  return {
    gl,
    prog,
    buf,
    loc: {
      res: u("u_res"),
      dpr: u("u_dpr"),
      size: u("u_size"),
      pad: u("u_pad"),
      radius: u("u_radius"),
      phase: u("u_phase"),
      arc: u("u_arc"),
      glow: u("u_glow"),
      thickness: u("u_thickness"),
      intensity: u("u_intensity"),
      fade: u("u_fade"),
      dark: u("u_dark"),
      colors: u("u_colors[0]"),
      count: u("u_count"),
    },
  };
}
