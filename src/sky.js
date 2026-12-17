// The painted sky. Evaluated once into a texture at startup, then just sampled.
import * as THREE from 'three';

const PAINT = /* glsl */ `
precision highp float;
varying vec2 vUv;
float hash(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 hash3(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+7.1; a*=.5; } return s; }
float puff(vec3 p){ // round lobes
  vec3 i=floor(p), f=fract(p); float m=1.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 g=vec3(x,y,z); vec3 r=g+hash3(i+g)-f; m=min(m,dot(r,r)); }
  return 1.-sqrt(m);
}
float puffs(vec3 d){ vec3 w = d + (fbm(d*14.)-.5)*.05; return .56*puff(w*6.5)+.29*puff(w*15.)+.15*puff(w*36.); }
vec3 dirOf(float az, float el){ return vec3(sin(az)*cos(el), sin(el), cos(az)*cos(el)); }
float wrap(float a){ return mod(a+180.,360.)-180.; }
float ss(float a,float b,float x){ return smoothstep(a,b,x); }

const float TOWER = 43.; // azimuth of the thunderhead, degrees

// Upright clouds: the thunderhead, its neighbours and the bank along the horizon
float towers(float az, float el){
  vec3 d = dirOf(radians(az), radians(el));
  float n = puffs(d);
  float a = wrap(az - TOWER);
  float wisp = fbm(d*vec3(5.,9.,5.)+3.);
  float w = mix(13., 8.5, ss(0.,11.,el));
  w += 4.*ss(10.,15.,el)*(1.-ss(15.,21.,el));
  float flare = ss(19.,50.,el);
  w += flare*44.;
  float side = mix(1.12, .88, ss(-12.,12.,a));
  float trunk = (w*side - abs(a))/mix(8.,16.,flare) + mix((n-.5)*1.7, (wisp-.5)*2.2 + (n-.5)*.35, flare);
  trunk -= ss(58.,78.,el)*4.;
  vec2 q = vec2(wrap(az-TOWER-19.)/6., (el-16.)/3.4);
  float island = (1.-length(q))*1.1 + (n-.55)*1.5;
  q = vec2(wrap(az-TOWER-150.)/17., (el-13.)/11.);
  float far1 = (1.-length(q))*1.5 + (n-.5)*2.6;
  q = vec2(wrap(az-TOWER+118.)/24., (el-9.)/10.);
  float far2 = (1.-length(q))*1.5 + (n-.5)*2.6;
  float h = fbm(vec3(d.xz*2.6, 4.)); float h2 = fbm(vec3(d.xz*7., 9.));
  float bank = (.4 + 15.*ss(.44,.72,h)*h2 - el)/4.2 + (n-.5)*2.6;
  return max(max(trunk, island), max(max(far1, far2), bank));
}

// Cloud deck far below, as a flat layer
float deck(vec3 d){
  vec2 q = d.xz / max(-d.y, .02);
  float f = fbm(vec3(q*vec2(.85,1.15)+vec2(2.3,1.1), 1.));
  float r = fbm(vec3(q*4.2+5., 2.));
  float e = fbm(vec3(q*15.+1., 3.)) * ss(.02,.35,-d.y);
  return f*.8 + r*.26 + e*.10 - .585 + .03*sin(q.x*1.3);
}

void main(){
  float az = (vUv.x-.5)*360., el = (vUv.y-.5)*180.;
  vec3 d = dirOf(radians(az), radians(el));
  vec3 c;
  if (el > 0.) {
    c = mix(vec3(.94,.89,.82), vec3(.62,.82,.88), ss(0.,6.,el));
    c = mix(c, vec3(.27,.61,.81), ss(3.,17.,el));
    c = mix(c, vec3(.14,.39,.71), ss(13.,36.,el));
    c = mix(c, vec3(.10,.25,.56), ss(32.,75.,el));
  } else {
    c = mix(vec3(.80,.83,.85), vec3(.42,.57,.74), ss(0.,5.,-el));
    c = mix(c, vec3(.27,.40,.65), ss(4.,20.,-el));
    c = mix(c, vec3(.15,.22,.46), ss(15.,50.,-el));
    c += (fbm(vec3(d.xz/max(-d.y,.02)*vec2(.5,1.6), 8.))-.5)*.07;
  }
  vec3 lit = vec3(.985,.96,.965), mid = vec3(.87,.84,.90), dark = vec3(.66,.67,.79);

  if (el < 4.) {
    float k = deck(d);
    vec3 l = normalize(d + vec3(-.035,0.,.02)*(1.+2.*abs(d.y)));
    float shade = clamp((k-deck(l))*9.+.5, 0., 1.);
    vec3 cc = mix(mix(dark, mid, ss(.1,.5,shade)), lit, ss(.45,.8,shade));
    cc = mix(cc, vec3(.84,.83,.88), .25);
    float al = ss(0.,.028,k) * ss(.8,7.,-el);
    c = mix(c, cc, al*.96);
  }
  if (el > -3.) {
    float k = towers(az, el);
    float s1 = towers(az-1.8, el+2.4);
    float shade = clamp((k-s1)*.62+.5 + .14*sin(radians(wrap(az-TOWER))*-5.)*ss(0.,12.,el), 0., 1.);
    vec3 cc = mix(mix(dark, mid, ss(.05,.42,shade)), lit, ss(.38,.75,shade));
    cc = mix(cc, vec3(.80,.78,.86), ss(24.,52.,el)*.75); // underside of the anvil
    cc = mix(cc, vec3(.93,.89,.88), (1.-ss(0.,7.,el))*.55); // haze at the foot
    float soft = mix(.14, .7, ss(26.,50.,el));
    c = mix(c, cc, ss(0.,soft,k) * ss(-2.5,.8,el));
  }
  c = mix(c, vec3(.90,.89,.88), exp(-abs(el)*.75)*.6);
  c += (hash(vec3(gl_FragCoord.xy,1.))-.5)/255.;
  gl_FragColor = vec4(c,1.);
}`;

export function buildSky(renderer) {
  const w = Math.min(6144, renderer.capabilities.maxTextureSize); const h = w / 2;
  const target = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
  const mat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: PAINT, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(quad);
  const cam = new THREE.Camera();
  // Paint in strips so a slow GPU never stalls on one long draw
  target.scissorTest = true;
  const N = 12;
  for (let i = 0; i < N; i++) {
    const y = Math.floor((h * i) / N);
    target.scissor.set(0, y, w, Math.ceil(h / N) + 1);
    renderer.setRenderTarget(target); renderer.render(scene, cam);
  }
  renderer.setRenderTarget(null);
  mat.dispose(); quad.geometry.dispose();

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, toneMapped: false,
      uniforms: { map: { value: target.texture } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); }',
      fragmentShader: `uniform sampler2D map; varying vec3 vD;
        void main(){ vec3 d = normalize(vD);
          gl_FragColor = vec4(texture2D(map, vec2(atan(d.x, d.z)/6.2831853+.5, asin(clamp(d.y,-1.,1.))/3.14159265+.5)).rgb, 1.); }`,
    }),
  );
  dome.frustumCulled = false; dome.renderOrder = -1;
  return dome;
}
