// WebGL scenes: candlelit rooms, moving skies and stone corridors. Drawn off screen, then copied to the 2D canvas.
import { W, H, SHARP, g } from './draw.js';
const glc = document.createElement('canvas'); glc.width = W; glc.height = H;
const gl = glc.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
const COMMON = `precision highp float;uniform vec2 R;uniform float t,K;
#define FC (gl_FragCoord/K)
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float fb(vec2 p){return .5*no(p)+.25*no(p*2.1+7.)+.125*no(p*4.3+3.)+.06*no(p*8.7);}
`;
const SOURCES = {
  // A drawing appears line by line on paper, colour spreads through it from drops of water, and then the real picture shows through.
  ink: COMMON + `uniform sampler2D A,B;uniform vec2 pen,wet;uniform float alive;
float drop(vec2 p,vec2 at,float late){return length(p-at*R)/length(R)/.52*.62+late;}
void main(){vec2 f=vec2(FC.x,R.y-FC.y),q=f/R;vec2 l=texture2D(B,q).rg;float at=pen.x+l.g*pen.y,a=l.r*clamp((t-at)/.07,0.,1.);a*=.86+.2*exp(-max(t-at,0.)/.45);
float d=min(min(drop(f,vec2(.64,.4),0.),drop(f,vec2(.32,.27),.08)),min(min(drop(f,vec2(.78,.76),.1),drop(f,vec2(.17,.62),.14)),min(drop(f,vec2(.5,.86),.1),drop(f,vec2(.95,.15),.24))));
d+=(fb(f*.006+4.)-.47)*.5+(fb(f*.03)-.47)*.12;float c=(t-wet.x)/wet.y*1.25-d,k=smoothstep(0.,.13,c),rim=exp(-pow((c-.05)/.04,2.))*.5*(1.-alive);
vec3 paper=vec3(.945,.894,.792)*(1.+(fb(f*.0042)-.47)*.07+(h1(floor(f))-.5)*.025)*(1.-.16*pow(length((f-R*.5)/R)*1.35,3.));
vec3 w=texture2D(A,q).rgb;float m=dot(w,vec3(.3333));w=pow(clamp(m+(w-m)*1.35,0.,1.),vec3(mix(.62,1.,alive)));
vec3 col=mix(paper,(paper*.35+.65)*w,k);col*=mix(vec3(1.),w,rim);col=mix(col,vec3(.15,.09,.075),clamp(a,0.,1.));float o=1.-alive;gl_FragColor=vec4(col*o,o);}`,
  // Each light owns the pixels nearest to it, so putting one out darkens its part of the room.
  room: COMMON + `uniform sampler2D A;uniform vec3 cam;uniform vec4 L[16];uniform vec2 dim;uniform float k0;
void main(){vec2 f=vec2(FC.x,R.y-FC.y);vec2 p=cam.xy+(f-R*.5)/cam.z;float w=0.,b=0.;vec3 glow=vec3(0);vec2 q=p;
for(int i=0;i<16;i++){if(L[i].z<=0.)continue;vec2 d=p-L[i].xy;float r=L[i].z;float k=1./(1.+dot(d,d)/(r*r*.5));k*=k;w+=k;b+=k*L[i].w;
 float fr=r*.13;float up=exp(-dot(d,d)/(fr*fr*2.));q.x+=up*sin(t*8.+p.y*.35+float(i)*2.)*k0;q.y+=up*sin(t*6.3+float(i)*4.)*k0*.8;
 glow+=vec3(1.,.55,.18)*exp(-length(d)/(r*.42))*.20*max(0.,L[i].w-.12);}
b=w>0.?b/w:1.;vec3 c=texture2D(A,q/dim).rgb*b;c+=glow*(.35+c);c+=vec3(.05,.033,.018)*fb(p*.006/k0+vec2(t*.05,-t*.03))*b;gl_FragColor=vec4(c,1);}`,
  // Two copies of the picture drift along a swirl and cross-fade, so it flows for ever without a jump.
  flow: COMMON + `uniform sampler2D A,B,M;uniform vec3 cam;uniform vec2 dim;uniform vec3 swirl;uniform vec4 flash;uniform float speed,k0;
vec2 flow(vec2 p){vec2 d=p-swirl.xy;float r=length(d);vec2 v=vec2(d.y,-d.x)/(r+90.*k0)*swirl.z;v+=1.1*vec2(fb(p*.007/k0+3.)-.47,fb(p*.007/k0+19.)-.47);return v*(34.*k0+r*.05);}
vec3 S(vec2 p){vec2 v=flow(p);float a=fract(t*.17*speed+no(p*.004/k0)*.6),b=fract(a+.5);vec3 x=texture2D(B,(p-v*(a-.5)*1.7)/dim).rgb,y=texture2D(B,(p-v*(b-.5)*1.7)/dim).rgb;float k=abs(a*2.-1.);return mix(x,y,k)*(1.+.22*(1.-abs(2.*k-1.)));}
void main(){vec2 f=vec2(FC.x,R.y-FC.y)-R*.5;vec2 p=cam.xy+f/cam.z,ps=p+5.*k0*vec2(sin(p.y*.012/k0+t*.9),cos(p.x*.011/k0+t*.7));vec3 c=S(ps);
c*=.86+.16*sin(t*.8+ps.x*.004/k0);float near=exp(-length(ps-flash.xy)/max(flash.z,1.));c*=1.+2.*flash.w*near;c+=vec3(.25,.1,.08)*flash.w*near;
float m=texture2D(M,p/dim).r;vec3 k=texture2D(A,p/dim).rgb;k*=.85+.1*sin(t*1.1)+.05*sin(t*2.7)+.6*flash.w*near;gl_FragColor=vec4(mix(k,c,m),1);}`,
  // Mist rolling over water under a low light. There is nothing in it to give a secret away.
  mist: COMMON + `uniform vec3 tint;uniform float seen,seed;
void main(){vec2 u=(FC.xy-R*.5)/R.y;float hz=-.08,y=u.y-hz;vec2 q;float sea=smoothstep(.004,-.004,y);
q=mix(vec2(u.x*1.3,y*2.6),vec2(u.x*.55/(.10-y),.9/(.10-y)),sea);
vec2 d=vec2(t*.055,t*.012)+seed*7.;float a=fb(q*1.2+d),b=fb(q*1.1+vec2(a*1.9-t*.03,a+t*.02)+seed*3.);float m=smoothstep(.22,.72,b);
vec2 l=vec2(u.x-(.46*sin(seed*2.4)),y*1.5-.10);float lamp=exp(-dot(l,l)*5.5)*(.94+.06*sin(t*.7));float column=exp(-l.x*l.x*22.)*(.45+.55*no(vec2(u.x*26.,y*90.+t*1.1)));
vec3 c=tint*(.055+.62*lamp*(.35+m)+.17*m*exp(-abs(y)*3.2));c=mix(c,tint*(.03+.10*m+.42*column*exp(y*3.4)),sea);
c+=tint*.16*exp(-y*y*420.)*(.5+m);c*=1.-.55*dot(u,u);gl_FragColor=vec4(max(c*seen,0.),1);}`,
  // A painting in layers: the nearer something is, the more it moves. A is the picture, B what is behind its near things, C the near things, M how near, water and sky.
  place: COMMON + `uniform sampler2D A,B,C,M;uniform vec4 cam,drift,L[6];uniform vec2 pan;uniform vec3 near,burst,tint;uniform float cut,sway,haze;const vec2 S=vec2(1000.,562.5);
vec2 at(vec2 p,float d){return (p-pan*d+cam.xy*cam.w*d)/(1.+cam.w*d);}
float gone(vec2 p){return smoothstep(.03,.25,max(texture2D(C,p/S).r,max(texture2D(C,(p+vec2(2.4,1.6))/S).r,texture2D(C,(p-vec2(2.4,1.6))/S).r)));}
vec3 far(vec2 p){vec3 c=texture2D(A,p/S).rgb;if(cut>.5){float k=gone(p);if(k>0.)c=mix(c,texture2D(B,p/S).rgb,k);}return c;}
void main(){vec2 f=vec2(FC.x,R.y-FC.y),o=cam.xy+(f-R*.5)*cam.z,p=at(o,.3);vec3 m;for(int i=0;i<3;i++){m=texture2D(M,p/S).rgb;p=at(o,m.r);}
vec2 q=p;for(int i=0;i<6;i++){if(L[i].w<.5)continue;vec2 d=p-L[i].xy;float r=L[i].z*.16,e=dot(d,d)/(r*r);if(e>9.)continue;float k=exp(-e);q.x+=k*sin(t*7.+p.y*.5+float(i)*2.)*.7;q.y+=k*sin(t*5.3+float(i)*4.)*.7;}
float deep=.25+m.r;if(m.g>.004&&drift.z>0.)q+=m.g*drift.z*deep*vec2(no(vec2(p.x*.02,p.y*.32/deep-t*1.1))-.5+.5*(no(vec2(p.x*.05+9.,p.y*.7/deep+t*1.7))-.5),.35*(no(vec2(p.x*.04+t*.6,p.y*.3))-.5));
vec2 v=drift.xy*m.g*(.4+m.r)+vec2(drift.w,0.)*m.b;if(burst.z>0.){vec2 d=(q-burst.xy)/burst.z;float b=m.g*exp(-dot(d,d)*1.6);v=mix(v,vec2(d.x*34.+4.,d.y*26.-13.),min(1.,b*1.5));}
vec3 c;float e=dot(v,v);if(e>.02){float a=fract(t*.13+no(p*.02)*.8),b=fract(a+.5),k=abs(a*2.-1.);c=mix(far(q-v*(a-.5)*2.),far(q-v*(b-.5)*2.),k);}else c=far(q);
if(haze>0.){float mi=haze*(1.-.75*m.r)*smoothstep(.25,.75,fb(vec2(p.x*.006-t*.05,p.y*.017+t*.012)+3.))*smoothstep(0.,.5,p.y/S.y);c=mix(c,tint*(.25+.75*dot(c,vec3(.33))+.18),mi*.75);}
if(cut>.5){float d=near.x;vec2 n=at(o,d);for(int i=0;i<3;i++){d=near.x+near.y*n.x/1000.+near.z*n.y/562.5;n=at(o,d);}
if(sway>0.&&n.y<430.){float up=1.-smoothstep(150.,430.,n.y);n+=sway*up*vec2(fb(n*.012+vec2(t*.32,0.))-.47+.35*(no(n*.07+t*.9)-.5),.5*(fb(n*.013+vec2(5.,t*.28))-.47));}
float a=texture2D(C,n/S).r;if(a>.12)c=mix(c,texture2D(A,n/S).rgb,smoothstep(.12,.88,a));}
gl_FragColor=vec4(c,1);}`,
  // Weather, as light on black, to be added to whatever is already there. air is mist, rain, snow and embers. dust is with the wind.
  air: COMMON + `uniform vec4 air;uniform vec3 tint;uniform float dust;
float rain(vec2 u,float n,float s,float seed){u.x+=u.y*.16;float x=u.x*n,c=floor(x),r=h1(vec2(c,seed));float y=u.y*.62+t*s*(.8+.4*r)+r*17.,k=floor(y),a=h1(vec2(c*1.7+k,seed+3.));float l=fract(y),g=smoothstep(.0,.02,l)*(1.-smoothstep(.04,.13+.12*a,l));return step(.42,a)*(.45+.55*a)*g*exp(-pow((fract(x)-.5)*9.,2.));}
float bits(vec2 u,float n,vec2 v,float size,float seed){u=u*n+v*t;u.x+=.35*sin(t*.7+u.y*.8+seed);vec2 c=floor(u);float s=0.;vec2 r=vec2(h1(c+seed),h1(c+seed+7.3));vec2 d=fract(u)-.2-.6*r;return step(.45,h1(c+seed+3.1))*smoothstep(size,size*.15,length(d))*(.5+.5*r.x);}
void main(){vec2 u=vec2(FC.x-R.x*.5,FC.y)/min(R.x,R.y);vec3 c=vec3(0);float low=1.-smoothstep(.0,.95,FC.y/R.y);
if(air.x>0.){float m=fb(vec2(u.x*1.1+t*.045,u.y*2.7-t*.015)+4.);m=smoothstep(.2,.8,fb(vec2(u.x*1.7-t*.06,u.y*3.2)+vec2(m*1.7,0.)));c+=tint*air.x*m*(.10+.34*low);}
if(air.y>0.)c+=vec3(.62,.72,.82)*air.y*(.34*rain(u,34.,2.1,1.)+.26*rain(u+.3,62.,1.8,5.)+.17*rain(u+.7,115.,1.4,9.)+.10*rain(u+.1,190.,1.1,13.));
if(air.z>0.)c+=vec3(.82,.87,.95)*air.z*(.75*bits(u,3.6,vec2(.35,.85),.085,1.)+.62*bits(u+3.,6.5,vec2(.5,1.1),.10,5.)+.5*bits(u+7.,12.,vec2(.7,1.5),.11,9.)+.35*bits(u+11.,21.,vec2(.9,1.9),.12,13.));
if(air.w>0.){float a=bits(u,5.,vec2(-.2,-.75),.045,2.)+.8*bits(u+4.,8.5,vec2(-.35,-1.1),.05,6.)+.6*bits(u+8.,14.,vec2(-.5,-1.5),.06,11.);c+=vec3(1.,.48,.14)*a*air.w*(.45+.75*low)*(.75+.25*sin(t*3.+u.x*30.))*1.3;}
if(dust>0.)c+=vec3(1.,.86,.62)*dust*(.30*bits(u,5.,vec2(.07,-.05),.05,3.)+.24*bits(u+5.,10.,vec2(.12,-.08),.06,8.)+.16*bits(u+9.,19.,vec2(.2,-.1),.08,12.));
gl_FragColor=vec4(c,1);}`,
  corridor: COMMON + `uniform float z0,seen;uniform vec3 stone;
float cx(float z){return 1.9*sin(z*.36)+1.2*sin(z*.61+1.3);}
float map(vec3 p){p.x-=cx(p.z);float rb=.13*smoothstep(.30,.24,abs(mod(p.z,3.4)-1.7));float r=1.12-rb;float w=p.y>.55?r-length(vec2(p.x,p.y-.55)):r-abs(p.x);
 float c=floor(p.z/6.8),sd=mod(c,2.)<.5?1.:-1.;vec3 q=vec3(p.x*sd-2.2,p.y+.2,mod(p.z,6.8)-3.4);float dr=min(min(1.9-abs(q.x),1.05-abs(q.y)),.5-abs(q.z));w=max(w,dr);return min(w,p.y+1.25);}
float bump(vec2 u){u*=vec2(2.1,4.1);float row=floor(u.y);u.x+=.5*mod(row,2.)+.13*h1(vec2(row,4.));vec2 f=abs(fract(u)-.5);float e=max(f.x-.46,(f.y-.44)*.55);return smoothstep(.022,-.02,e+.02*(fb(u*5.)-.5))*(.7+.3*h1(floor(u)+3.))+.75*fb(u*4.);}
void main(){vec2 u=(FC.xy-R*.5)/R.y;vec3 o=vec3(cx(z0)*.93,-.02+.03*sin(z0*2.2),z0);float zt=z0+2.3;vec3 f=normalize(vec3(cx(zt)-o.x,-.03,2.3)),r=normalize(cross(vec3(0,1,0),f)),up=cross(f,r);vec3 d=normalize(f*.82+r*u.x+up*u.y);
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
  const k = w === W ? SHARP : 1, pw = Math.round(w * k), ph = Math.round(h * k); // what fills the frame is drawn as sharp as the frame
  working(); const p = program(name); if (glc.width !== pw || glc.height !== ph) { glc.width = pw; glc.height = ph; }
  gl.viewport(0, 0, pw, ph); gl.useProgram(p); const at = (k) => gl.getUniformLocation(p, k);
  gl.uniform2f(at('R'), w, h); gl.uniform1f(at('t'), t); gl.uniform1f(at('K'), k);
  Object.entries(images).forEach(([k, img], i) => { bind(img, i); gl.uniform1i(at(k), i); });
  for (const [k, v] of Object.entries(uniforms)) { if (typeof v === 'number') gl.uniform1f(at(k), v); else if (v instanceof Float32Array) gl.uniform4fv(at(k), v); else gl[`uniform${v.length}f`](at(k), ...v); }
  gl.drawArrays(gl.TRIANGLES, 0, 3); g.imageSmoothingQuality = 'high'; g.drawImage(glc, 0, 0, W, H); working(); // or the frame could be black
}
