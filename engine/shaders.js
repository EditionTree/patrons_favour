// WebGL scenes: candlelit rooms, moving skies and stone corridors. Drawn off screen, then copied to the 2D canvas.
import { W, H, g } from './draw.js';
const glc = document.createElement('canvas'); glc.width = W; glc.height = H;
const gl = glc.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
const COMMON = `precision highp float;uniform vec2 R;uniform float t;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float fb(vec2 p){return .5*no(p)+.25*no(p*2.1+7.)+.125*no(p*4.3+3.)+.06*no(p*8.7);}
`;
const SOURCES = {
  // Each light owns the pixels nearest to it, so putting one out darkens its part of the room.
  room: COMMON + `uniform sampler2D A;uniform vec3 cam;uniform vec4 L[16];uniform vec2 dim;uniform float k0;
void main(){vec2 f=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);vec2 p=cam.xy+(f-R*.5)/cam.z;float w=0.,b=0.;vec3 glow=vec3(0);vec2 q=p;
for(int i=0;i<16;i++){if(L[i].z<=0.)continue;vec2 d=p-L[i].xy;float r=L[i].z;float k=1./(1.+dot(d,d)/(r*r*.5));k*=k;w+=k;b+=k*L[i].w;
 float fr=r*.13;float up=exp(-dot(d,d)/(fr*fr*2.));q.x+=up*sin(t*8.+p.y*.35+float(i)*2.)*k0;q.y+=up*sin(t*6.3+float(i)*4.)*k0*.8;
 glow+=vec3(1.,.55,.18)*exp(-length(d)/(r*.42))*.20*max(0.,L[i].w-.12);}
b=w>0.?b/w:1.;vec3 c=texture2D(A,q/dim).rgb*b;c+=glow*(.35+c);c+=vec3(.05,.033,.018)*fb(p*.006/k0+vec2(t*.05,-t*.03))*b;gl_FragColor=vec4(c,1);}`,
  // Two copies of the picture drift along a swirl and cross-fade, so it flows for ever without a jump.
  flow: COMMON + `uniform sampler2D A,B,M;uniform vec3 cam;uniform vec2 dim;uniform vec3 swirl;uniform vec4 flash;uniform float speed,k0;
vec2 flow(vec2 p){vec2 d=p-swirl.xy;float r=length(d);vec2 v=vec2(d.y,-d.x)/(r+90.*k0)*swirl.z;v+=1.1*vec2(fb(p*.007/k0+3.)-.47,fb(p*.007/k0+19.)-.47);return v*(34.*k0+r*.05);}
vec3 S(vec2 p){vec2 v=flow(p);float a=fract(t*.17*speed+no(p*.004/k0)*.6),b=fract(a+.5);vec3 x=texture2D(B,(p-v*(a-.5)*1.7)/dim).rgb,y=texture2D(B,(p-v*(b-.5)*1.7)/dim).rgb;float k=abs(a*2.-1.);return mix(x,y,k)*(1.+.22*(1.-abs(2.*k-1.)));}
void main(){vec2 f=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)-R*.5;vec2 p=cam.xy+f/cam.z,ps=p+5.*k0*vec2(sin(p.y*.012/k0+t*.9),cos(p.x*.011/k0+t*.7));vec3 c=S(ps);
c*=.86+.16*sin(t*.8+ps.x*.004/k0);float near=exp(-length(ps-flash.xy)/max(flash.z,1.));c*=1.+2.*flash.w*near;c+=vec3(.25,.1,.08)*flash.w*near;
float m=texture2D(M,p/dim).r;vec3 k=texture2D(A,p/dim).rgb;k*=.85+.1*sin(t*1.1)+.05*sin(t*2.7)+.6*flash.w*near;gl_FragColor=vec4(mix(k,c,m),1);}`,
  // Mist rolling over water under a low light. There is nothing in it to give a secret away.
  mist: COMMON + `uniform vec3 tint;uniform float seen,seed;
void main(){vec2 u=(gl_FragCoord.xy-R*.5)/R.y;float hz=-.08,y=u.y-hz;vec2 q;float sea=smoothstep(.004,-.004,y);
q=mix(vec2(u.x*1.3,y*2.6),vec2(u.x*.55/(.10-y),.9/(.10-y)),sea);
vec2 d=vec2(t*.055,t*.012)+seed*7.;float a=fb(q*1.2+d),b=fb(q*1.1+vec2(a*1.9-t*.03,a+t*.02)+seed*3.);float m=smoothstep(.22,.72,b);
vec2 l=vec2(u.x-(.46*sin(seed*2.4)),y*1.5-.10);float lamp=exp(-dot(l,l)*5.5)*(.94+.06*sin(t*.7));float column=exp(-l.x*l.x*22.)*(.45+.55*no(vec2(u.x*26.,y*90.+t*1.1)));
vec3 c=tint*(.055+.62*lamp*(.35+m)+.17*m*exp(-abs(y)*3.2));c=mix(c,tint*(.03+.10*m+.42*column*exp(y*3.4)),sea);
c+=tint*.16*exp(-y*y*420.)*(.5+m);c*=1.-.55*dot(u,u);gl_FragColor=vec4(max(c*seen,0.),1);}`,
  corridor: COMMON + `uniform float z0,seen;uniform vec3 stone;
float cx(float z){return 1.9*sin(z*.36)+1.2*sin(z*.61+1.3);}
float map(vec3 p){p.x-=cx(p.z);float rb=.13*smoothstep(.30,.24,abs(mod(p.z,3.4)-1.7));float r=1.12-rb;float w=p.y>.55?r-length(vec2(p.x,p.y-.55)):r-abs(p.x);
 float c=floor(p.z/6.8),sd=mod(c,2.)<.5?1.:-1.;vec3 q=vec3(p.x*sd-2.2,p.y+.2,mod(p.z,6.8)-3.4);float dr=min(min(1.9-abs(q.x),1.05-abs(q.y)),.5-abs(q.z));w=max(w,dr);return min(w,p.y+1.25);}
float bump(vec2 u){u*=vec2(2.1,4.1);float row=floor(u.y);u.x+=.5*mod(row,2.)+.13*h1(vec2(row,4.));vec2 f=abs(fract(u)-.5);float e=max(f.x-.46,(f.y-.44)*.55);return smoothstep(.022,-.02,e+.02*(fb(u*5.)-.5))*(.7+.3*h1(floor(u)+3.))+.75*fb(u*4.);}
void main(){vec2 u=(gl_FragCoord.xy-R*.5)/R.y;vec3 o=vec3(cx(z0)*.93,-.02+.03*sin(z0*2.2),z0);float zt=z0+2.3;vec3 f=normalize(vec3(cx(zt)-o.x,-.03,2.3)),r=normalize(cross(vec3(0,1,0),f)),up=cross(f,r);vec3 d=normalize(f*.82+r*u.x+up*u.y);
float s=.05,m;vec3 p;for(int i=0;i<72;i++){p=o+d*s;m=map(p);if(m<.004||s>13.)break;s+=m*.62;}
vec2 e=vec2(.004,0);vec3 n=normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));
vec3 a=abs(n);float c=p.x-cx(p.z);vec2 w=a.y>.75&&p.y<0.?vec2(p.x,p.z)*vec2(.75,.42):(p.y>.55?vec2(p.z,.55+1.1*atan(p.y-.55,abs(c))):vec2(a.z>.7?p.x:p.z,p.y));
float b=bump(w),bx=bump(w+vec2(.012,0.)),by=bump(w+vec2(0.,.012));vec3 tn=a.y>.75?vec3(1,0,0):vec3(0,0,1),bn=normalize(cross(n,tn));vec3 N=normalize(n+(tn*(b-bx)+bn*(b-by))*2.6);
vec3 l=normalize(o+vec3(.25,.35,.1)-p);float df=max(0.,dot(N,l))*.85+.12;float fall=1./(1.+s*s*.16)*exp(-s*.23);float ao=clamp(map(p+n*.28)/.28,0.,1.)*.75+.25;
vec3 col=mix(vec3(.26,.25,.28),stone,fb(w*1.7))*(.12+1.05*b*b);col*=df*fall*ao*2.1;col*=.55+.9*fb(w*.8+20.);col*=1.-.35*smoothstep(.45,.75,fb(w*vec2(3.,.7)+9.));
float mist=fb(vec2(atan(u.y,u.x)*1.5,s*.5-t*.12))*(1.-exp(-s*.1));col+=vec3(.030,.034,.044)*mist*seen;gl_FragColor=vec4(pow(max(col*seen,0.),vec3(1.05)),1);}`,
};
const programs = {}, textures = new Map();
function program(name) {
  if (programs[name]) return programs[name];
  const p = gl.createProgram();
  for (const [kind, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'], [gl.FRAGMENT_SHADER, SOURCES[name]]]) {
    const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { working(); throw new Error(`${name} shader: ${gl.getShaderInfoLog(s)}`); };
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); return programs[name] = p;
}
function setup() { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
if (gl) setup();
let restored = () => {};
/** Call f when the graphics card comes back after stopping. */
export const onrestore = (f) => { restored = f; };
// Windows resets the graphics card when it is overloaded or its driver updates. Everything on it is then gone.
glc.addEventListener('webglcontextlost', (e) => e.preventDefault());
glc.addEventListener('webglcontextrestored', () => { for (const k of Object.keys(programs)) delete programs[k]; textures.clear(); setup(); restored(); });
const working = () => { if (gl.isContextLost()) throw new Error('The graphics card stopped for a moment.'); };
function bind(img, unit) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  if (!textures.has(img)) {
    const x = gl.createTexture(); textures.set(img, x); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  }
  gl.bindTexture(gl.TEXTURE_2D, textures.get(img));
}
/** Drop every texture, so a changed storyboard can be shown afresh. */
export function forget() { for (const x of textures.values()) gl.deleteTexture(x); textures.clear(); }
export function shade(name, t, w, h, uniforms, images = {}) {
  if (!gl) throw new Error('This browser has no WebGL, which the room, flow, mist and corridor effects need.');
  working(); const p = program(name); if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; }
  gl.viewport(0, 0, w, h); gl.useProgram(p); const at = (k) => gl.getUniformLocation(p, k);
  gl.uniform2f(at('R'), w, h); gl.uniform1f(at('t'), t);
  Object.entries(images).forEach(([k, img], i) => { bind(img, i); gl.uniform1i(at(k), i); });
  for (const [k, v] of Object.entries(uniforms)) { if (typeof v === 'number') gl.uniform1f(at(k), v); else if (v instanceof Float32Array) gl.uniform4fv(at(k), v); else gl[`uniform${v.length}f`](at(k), ...v); }
  gl.drawArrays(gl.TRIANGLES, 0, 3); g.imageSmoothingQuality = 'high'; g.drawImage(glc, 0, 0, W, H); working(); // or the frame could be black
}
