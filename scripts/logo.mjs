/** Desenha a logo do Grão a Grão: um livro encapado no mesmo pano do app. Um livro de verdade em 3D, fotografado por um
 * traçador de raios em WebGL2: a trama é relevo, a luz é uma janela em cima à esquerda e a sombra é calculada.
 * npm run logo            todos os ícones em public/icones (uns 3 minutos)
 * npm run logo -- 180     só os que têm 180 no nome
 * node scripts/logo.mjs prova 512 lomb=anil zoom=.9 saida=/tmp/prova.png    rascunho com qualquer medida trocada */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { chromium } from '@playwright/test'

const AQUI = path.join(import.meta.dirname, '../public/icones')

const VS=`#version 300 es
in vec2 a; void main(){gl_Position=vec4(a,0.,1.);}`;
const FS=`#version 300 es
precision highp float; precision highp int;
out vec4 sai;
uniform vec2 uOff; uniform float uLado; uniform int uAm;
uniform float uPasso,uPag,uPontos,uRaioP,uFranjas,uFita,uMeia,uZoom,uRelevo,uCinza,uAlt,uGro,uDir,uCava;
uniform float uAbre,uCompF,uQueda,uPrega,uLinha,uFibra,uTrama; uniform vec2 uCentro; uniform vec3 uOlho; uniform float uGiro;
uniform vec3 cFundo,cLomb,cFita,cPonto,cPag,cCab; uniform vec3 cL[6]; uniform float uL[6]; uniform int uN;
const float PI=3.14159265;
#define W 1.0
#define H uAlt
#define T uGro
#define TB .046

uint hs(uint x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return x;}
uint sem; float rnd(){sem=hs(sem+0x9e3779b9u);return float(sem>>8)/16777216.;}
float h1(float n){return float(hs(uint(int(n)+90000))>>8)/16777216.;}
float h2(vec2 p){return float(hs(uint(int(p.x)+9000)*7919u^hs(uint(int(p.y)+9000)))>>8)/16777216.;}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y)*2.-1.;}

float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float tabua(vec3 p,vec3 c,vec3 b,float rc,float re){vec3 q=abs(p-c);vec2 w=q.xy-b.xy+rc;
  float d=length(max(w,0.))+min(max(w.x,w.y),0.)-rc;vec2 k=vec2(d,q.z-b.z)+re;return length(max(k,0.))+min(max(k.x,k.y),0.)-re;}
float cai(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float caps(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,s=b-a;return length(q-s*clamp(dot(q,s)/dot(s,s),0.,1.))-r;}
float bez(vec2 pos,vec2 A,vec2 B,vec2 C,out float tt){vec2 a=B-A,b=A-2.*B+C,c=a*2.,d=A-pos;float kk=1./dot(b,b),kx=kk*dot(a,b),ky=kk*(2.*dot(a,a)+dot(d,b))/3.,kz=kk*dot(d,a);
  float p=ky-kx*kx,p3=p*p*p,q=kx*(2.*kx*kx-3.*ky)+kz,h=q*q+4.*p3;
  if(h>=0.){h=sqrt(h);vec2 x=(vec2(h,-h)-q)/2.;vec2 uv=sign(x)*pow(abs(x),vec2(1./3.));float t=clamp(uv.x+uv.y-kx,0.,1.);tt=t;return length(d+(c+b*t)*t);}
  float z=sqrt(-p),v=acos(clamp(q/(p*z*2.),-1.,1.))/3.,m=cos(v),n=sin(v)*1.732050808;vec2 t=clamp(vec2(m+m,-n-m)*z-kx,0.,1.);
  vec2 e=d+(c+b*t.x)*t.x,f=d+(c+b*t.y)*t.y;float de=dot(e,e),df=dot(f,f);if(de<df){tt=t.x;return sqrt(de);}tt=t.y;return sqrt(df);}

// ---- trama: fio em pé e fio deitado se cruzando de verdade (centro em cosseno, corpo elíptico)
float trama(vec2 U,out float deit,out vec2 cel,out float alto){
  U+=.10*vec2(vn(U*vec2(.35,.13)),vn(U*vec2(.13,.35)));
  vec2 c=floor(U),f=U-c-.5; float s=mod(c.x+c.y,2.)<.5?1.:-1.;
  float gw=.545+.07*(h1(c.x)-.5)+.045*vn(vec2(c.x*3.7,U.y*.8)), gf=.49+.07*(h1(c.y+500.)-.5)+.045*vn(vec2(U.x*.8,c.y*3.7));
  float cw= .30*cos(PI*f.y)*s, cf=-.30*cos(PI*f.x)*s;
  float hw=cw+.42*sqrt(max(1.-f.x*f.x/(gw*gw),0.)), hf=cf+.42*sqrt(max(1.-f.y*f.y/(gf*gf),0.));
  float tw=0.,tf=0.;if(uFibra>0.){tw=uFibra*(.022*sin((f.y*1.2+f.x*3.+h1(c.x+9.))*2.*PI)+.050*vn(vec2(U.x*7.-U.y*2.2,U.y*1.1)));tf=uFibra*(.022*sin((f.x*1.2-f.y*3.+h1(c.y+7.))*2.*PI)+.050*vn(vec2(U.x*1.1,U.y*7.-U.x*2.2)+40.));}
  deit=hf>hw?1.:0.; cel=c; alto=max(hw+tw,hf+tf); return alto;}

float cx(){return -W*.5+.13;}
// posição no pano: anda pela capa e continua pelas beiradas e pela lombada
vec2 noPano(vec3 p){float x=p.x,y=p.y,z=p.z;float t0=T-z;
  float v=y+clamp(y*6.,-1.,1.)*(z>T*.5?max(t0,0.):z);
  float u=x; if(x>0.)u=x+(z>T*.5?max(t0,0.):z);
  if(x<-W*.5+.02){float ch=T*.5,R=(ch*ch+.011025)/.21;float a=atan(z-ch,-(p.x+W*.5-.02)+R-.105);u=-W*.5+.02-(asin(min(ch/R,1.))-a)*R;}
  return vec2(u,v);}
float acol(vec3 p){ // capa acolchoada: manta por baixo do pano
  float a=clamp((p.x+W*.5-.03)/(W-.03),0.,1.)*2.-1.,b=clamp(p.y/(H*.5),-1.,1.);a*=a;b*=b;
  float sp=(H-.10)/uPontos,dx=(p.x+W*.5-uMeia*.60);
  return .040*(1.-a*a)*(1.-b*b)-.010*exp(-dx*dx/.0011)*(.55+.45*cos((p.y+H*.5-.05)/sp*2.*PI))+uPrega*.006*vn(vec2(p.x*3.1+p.y*1.4,p.y*2.2-p.x)*1.6)*(1.-a*a)*(1.-b*b);}
float capa(vec3 p,out float part){
  float hy=H*.5; part=1.;
  vec3 q=p;if(p.z>T*.5)q.z-=acol(p);
  // sulco da dobra (charneira) e linha da costura
  float xs=-W*.5+uMeia*.60;
  float x0=-W*.5+.075;vec3 cb=vec3((x0+W*.5)*.5,0.,T-TB*.5),hb=vec3((W*.5-x0)*.5,hy,TB*.5);
  float d1=tabua(q,cb,hb,.045,.021);
  float d2=tabua(p,vec3(cb.xy,TB*.5),hb,.045,.021);
  float b=.105,ch=T*.5,R=(ch*ch+b*b)/(2.*b);vec2 e=vec2(-(p.x+W*.5-.02),abs(p.z-ch));
  float cxr=b-R; vec2 r=vec2(e.x-cxr,e.y);float al=asin(min(ch/R,1.));float an=atan(r.y,r.x);
  float da=an<al?abs(length(r)-R+.018):length(r-(R-.018)*vec2(cos(al),sin(al)));da-=.018;
  vec2 k=vec2(da,abs(p.y)-hy)+.014;float d3=length(max(k,0.))+min(max(k.x,k.y),0.)-.014;
  float d4=cai(p-vec3(-W*.5+.05,0.,T-.034),vec3(.075,hy-.004,.014),.010);
  float d5=cai(p-vec3(-W*.5+.05,0.,.020),vec3(.075,hy-.004,.014),.010);
  float d=smin(min(d1,d2),min(d3,min(d4,d5)),.030);
  return d;}

float pontoZ(float y){return 0.;}
float costura(vec3 p){float xs=-W*.5+uMeia*.60;float sp=(H-.10)/uPontos;float n=clamp(floor(p.y/sp+.5*mod(uPontos+1.,2.)*0.+ .5*mod(uPontos,2.)*0.),-1e3,1e3);
  float y=p.y+H*.5-.05;n=clamp(floor(y/sp),0.,uPontos-1.);y-=(n+.5)*sp;
  float L=sp*.31;float z=p.z-(T+acol(vec3(xs,p.y,T)))-uRaioP*.35+ (y/L)*(y/L)*uRaioP*.75;
  vec3 q=vec3(p.x-xs-(h1(n+40.)-.5)*.004-y*.05*(h1(n+77.)-.5),y,z);
  float yy=q.y;q.y-=clamp(q.y,-L,L);float an=atan(q.z,q.x);return (length(q)-uRaioP*(.84+.24*pow(abs(sin(an+yy/uRaioP*1.15+n)),.7)))*.7;}

float ondaF(float y){return .030*sin((y+H*.5)*5.2+.2)-.012;}
float fita(vec3 p,out float s){ // sai do miolo, cai pela beirada e pousa na mesa
  float y0=-H*.5;vec2 q=vec2(p.y-y0,p.z);
  float t1,t2;float a=bez(q,vec2(.16,T*.60),vec2(-.085,T*.66),vec2(-.125,T*.30),t1),b=bez(q,vec2(-.125,T*.30),vec2(-.145,.016),vec2(-.200+uPonta,.014),t2);
  float d=min(a,b);s=a<b?t1*.30:.30+t2*.26;
  float x=abs(p.x-uFitaX()-ondaF(p.y))-uFita;
  vec2 k=vec2(d-.0085,x)+.006;return (length(max(k,0.))+min(max(k.x,k.y),0.)-.006)*.9;}
float franja(vec3 p){float y0=-H*.5-.196+uPonta;float n=uFranjas,sp=2.*uFita/n;float x=p.x-uFitaX()-ondaF(p.y)+uFita;
  float d=1e3;float c0=floor(x/sp);
  for(int i=-1;i<=1;i++){float c=clamp(c0+float(i),0.,n-1.);float t=clamp((y0-p.y)/.13,0.,1.);
    float xc=(c+.5)*sp+(h1(c+11.)-.5)*sp*1.3*t*t+sp*.16*sin(t*5.+c*2.3)*t+(c/(n-1.)-.5)*uFita*.42*t;float L=uCompF*(.72+.40*h1(c+3.));
    float r=sp*.43*(1.-.30*smoothstep(.55,1.,(y0-p.y)/L));vec3 q=vec3(x-xc,p.y-clamp(p.y,y0-L,y0+.012),p.z-r*.9-.002);
    float an=atan(q.z,q.x);d=min(d,length(q)-r*(.80+.30*abs(sin(an+p.y/r*.80+c*1.7))));}
  // nós
  return d*.7;}

float miolo(vec3 p){float y=abs(p.y)-(H*.5-.038);float x=p.x;float a=(p.z-T*.5)/(T*.5);
  float xe=-W*.5+.045-.070*(1.-a*a);vec3 q=vec3(max(xe-x,x-(W*.5-.03)),y,abs(p.z-T*.5)-(T*.5-TB+.004));
  q+=.008;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.008;}
float cabec(vec3 p){float b=.075,ch=T*.5-.035,R=(ch*ch+b*b)/(2.*b);vec2 e=vec2(-(p.x+W*.5-.035),abs(p.z-T*.5));vec2 r=vec2(e.x-(b-R),e.y);
  float al=asin(ch/R),an=atan(r.y,r.x);float da=an<al?abs(length(r)-R+.02):length(r-(R-.02)*vec2(cos(al),sin(al)));
  return length(vec2(da,p.y+H*.5-.030))-.017;}

// cena: relevo só perto da superfície e só quando pedido
vec2 cena(vec3 p,bool fino){
  vec2 r=vec2(p.z,0.);float s,pt;
  float bb=cai(p-vec3(-.03,-.0,T*.5),vec3(W*.5+.12,H*.5+.03,T*.5+.06),.0);
  if(bb<.08){
    float d=capa(p,pt);
    if(fino&&d<.03){float de,al;vec2 c;d-=(trama(noPano(p)/uPasso,de,c,al)-.45)*uPasso*uRelevo*mix(.30,1.,smoothstep(.0,.035,H*.5-abs(p.y)));d*=.75;}
    if(d<r.x)r=vec2(d,1.);
    d=miolo(p);if(d<r.x)r=vec2(d,4.);
    if(uRaioP>.001){d=costura(p);if(d<r.x)r=vec2(d,7.);}
    d=cabec(p);if(d<r.x)r=vec2(d,8.);
  }else if(bb<r.x)r=vec2(bb,9.);
  float bf=cai(p-vec3(uFitaX(),-H*.5-.14,T*.4),vec3(uFita+.07,.32,T*.5),.0);
  if(bf<.06){
    float d=fita(p,s);
    if(fino&&d<.02){float de,al;vec2 c;d-=(trama(vec2(p.x-uFitaX()-ondaF(p.y),s)/(uPasso*.72),de,c,al)-.45)*uPasso*.72*uRelevo*.8;d*=.8;}
    if(d<r.x)r=vec2(d,5.);
    d=franja(p);if(d<r.x)r=vec2(d,6.);
  }else if(bf<r.x)r=vec2(bf,9.);
  return r;}

vec3 OL,DI,UP,FR,LUZ; vec4 SQ; // SQ: sorteio espalhado por igual dentro de cada ponto final
vec3 ceu(vec3 d){ // estúdio claro: janela grande em cima à esquerda, rebatedor embaixo
  float a=dot(d,normalize(LUZ+UP*.2)),b=max(dot(d,-FR),0.);return vec3(.62)+vec3(.50,.49,.46)*smoothstep(.1,.95,a)+vec3(.20)*b;}
bool sombra(vec3 p,vec3 l){float t=.004;for(int i=0;i<44;i++){float d=cena(p+l*t,false).x;if(d<.0006)return true;t+=max(d,.0025);if(p.z+l.z*t>T+.12)return false;}return false;}

vec3 corListra(float k){for(int i=0;i<uN;i++)if(k<uL[i])return cL[i];return cL[uN-1];}
vec3 cor(vec3 p,float id,vec3 n,out float ao,out float lan){
  ao=1.;lan=0.;
  if(id<.5)return cFundo;
  float de,al;vec2 c;
  if(id<1.5){vec2 q=noPano(p)/uPasso;al=trama(q,de,c,al);float x=(c.x+.5)*uPasso,y=(c.y+.5)*uPasso;
    float m=-W*.5+uMeia;vec3 k=cLomb;
    if(x>m){float f=uDir<.5?(x-m)/(W*.5-m):(H*.5-y)/H;k=corListra(clamp(f,0.,.9999));}
    float tom=1.+.13*(h1(de>.5?c.y+500.:c.x+31.)-.5)+.07*vn(q*vec2(.9,.25))+.05*vn(q*.09);
    k=mix(k,k*(1.+.75*uTrama)+vec3(.012)*uTrama,de);k*=tom;vec2 fq=de>.5?vec2(q.y*7.-q.x*2.2,q.x*1.1):vec2(q.x*7.-q.y*2.2,q.y*1.1);k*=1.+uFibra*(.17*vn(fq)+.07*vn(q*11.));ao=mix(uCava,1.,smoothstep(.05,.62,al));lan=1.;return k;}
  if(id<4.5){float z=p.z+.0035*vn(vec2(p.x*7.,p.z*30.))+.0016*vn(vec2(p.x*40.,p.z*160.));float f=(z-TB)/(T-2.*TB)*uPag;
    float l=abs(fract(f)-.5)*2.;float g=h1(floor(f));ao=1.;
    if(p.y<0.&&abs(n.y)>.3){ao=mix(1.-uLinha*(.7+.6*g),1.,smoothstep(.0,.6,1.-l+.10));}
    float ab=.0125*exp(-max(abs(p.x-uFx-ondaF(p.y))-uFita,0.)/.085);ao*=1.-uAbre*smoothstep(ab,ab*.35,abs(p.z-T*.606));return cPag*vec3(1.,.99,.965);}
  if(id<5.5){float s;fita(p,s);vec2 q=vec2(p.x-uFitaX()-ondaF(p.y),s)/(uPasso*.72);al=trama(q,de,c,al);ao=mix(uCava+.08,1.,smoothstep(.05,.62,al));lan=1.;
    vec3 k=cFita;return k*(1.+.12*(h1(c.x+88.)-.5)+.05*vn(q*.3));}
  if(id<6.5){float x=(p.x-uFitaX()-ondaF(p.y)+uFita)/(2.*uFita)*uFranjas;float tw=.5+.5*sin(p.y*2.*PI/(uFita/uFranjas*2.4)+fract(x)*5.);ao=.94+.06*tw;lan=1.;return cFita*(1.08+.24*(h1(floor(x)+5.)-.5));}
  if(id<7.5){float n1=abs(sin(atan(n.z,n.x)+(p.y+H*.5-.05)/uRaioP*1.15));ao=1.;lan=.4;return cPonto*.90*(1.+uFibra*.10*vn(vec2(p.x*900.+p.y*500.,p.y*260.)));}
  float a=atan(p.z-T*.5,.12-(p.x+W*.5));ao=.8+.2*abs(sin(a*17.));lan=.5;return sin(a*17.)>0.?cCab:cPonto;}

vec3 normal(vec3 p,float e){vec2 k=vec2(1.,-1.);return normalize(k.xyy*cena(p+k.xyy*e,true).x+k.yyx*cena(p+k.yyx*e,true).x+k.yxy*cena(p+k.yxy*e,true).x+k.xxx*cena(p+k.xxx*e,true).x);}
vec3 normalL(vec3 p,float e){vec2 k=vec2(1.,-1.);return normalize(k.xyy*cena(p+k.xyy*e,false).x+k.yyx*cena(p+k.yyx*e,false).x+k.yxy*cena(p+k.yxy*e,false).x+k.xxx*cena(p+k.xxx*e,false).x);}
vec3 naLuz(vec2 u,vec3 l){vec3 a=normalize(cross(l,vec3(.3,.9,.1))),b=cross(l,a);float r=sqrt(u.x)*uMole,t=u.y*2.*PI;return normalize(l+(a*cos(t)+b*sin(t))*r);}
const float KEY=1.0;
float vis2(vec3 p){return mix(.35,1.,smoothstep(-.02,.06,-p.y-(H*.5-.038)+.03));}
vec3 raio(vec3 ro,vec3 rd,float px){
  float t=0.;vec2 h;vec3 p;float t0=(ro.z-T-.09)/-rd.z;t=max(t0,0.);bool ok=false;
  for(int i=0;i<120;i++){p=ro+rd*t;h=cena(p,true);if(h.x<px*.8){ok=true;break;}t+=h.x;}
  if(h.y>8.5)h.y=0.;
  vec3 ng=h.y<.5?vec3(0,0,1):normalL(p,.004),n=h.y<.5?vec3(0,0,1):normal(p,max(px*.6,uPasso*.05));
  if(dot(n,-rd)<0.)n=normalize(n+rd*-dot(n,rd)*1.02);
  float ao,lan;vec3 al=cor(p,h.y,n,ao,lan);
  vec3 o=p+ng*max(.004,h.y>.5&&h.y<1.5?uPasso*.32:.004);
  vec3 l=naLuz(SQ.xy,LUZ);float nl=max(dot(n,l),0.);
  float vis=(dot(ng,l)>-.15&&nl>0.)?(sombra(o,l)?0.:1.):0.;
  float queda=1.-uQueda*dot(p-vec3(0.,0.,T*.5),-normalize(LUZ.xyz*vec3(1.,1.,0.)))*(h.y<.5?.45:1.);
  vec3 E=vec3(1.0,.985,.955)*KEY*nl*vis*mix(1.,ao,.55)*queda;
  // um rebote
  float r1=SQ.z,r2=SQ.w*2.*PI;vec3 a=normalize(cross(n,abs(n.x)>.5?vec3(0,1,0):vec3(1,0,0))),b=cross(n,a);vec3 d=normalize(a*cos(r2)*sqrt(r1)+b*sin(r2)*sqrt(r1)+n*sqrt(1.-r1));
  if(dot(d,ng)<0.)d-=1.9*dot(d,ng)*ng;
  float s=.006;bool bate=false;vec3 q;vec2 g;for(int i=0;i<30;i++){q=o+d*s;g=cena(q,false);if(g.x<.0012){bate=true;break;}s+=max(g.x,.004);if(q.z>T+.12&&d.z>0.)break;if(s>2.5)break;}
  vec3 A;if(bate){vec3 gn=g.y<.5||g.y>8.5?vec3(0,0,1):normalL(q,.004);float x,y;vec3 c2=cor(q,g.y>8.5?0.:g.y,gn,x,y);A=c2*(.42*ceu(gn)+.55*KEY*max(dot(gn,LUZ),0.)*(s>.12?1.:.35));}else A=ceu(d);
  E+=A*ao*.62;
  vec3 c=al*E;
  float fr=pow(1.-max(dot(n,-rd),0.),3.);c+=lan*fr*.22*(al*.6+.10)*(E*.7);
  if(h.y>3.5&&h.y<4.5)c=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.,.985,.95),.55)+al*.60*ao*vis2(p); // papel deixa passar luz
  return c;}

vec3 srgb(vec3 c){return mix(12.92*c,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));}
vec3 ombro(vec3 c){vec3 x=max(c-.80,0.);return min(c,.80)+.20*(1.-exp(-x/.20));}
uniform float uExp; uniform int uMasc,uSS;
void main(){
  vec2 px=gl_FragCoord.xy+uOff;sem=hs(uint(px.x)+uint(px.y)*65537u);
  FR=-normalize(uOlho);vec3 cima=vec3(sin(uGiro),cos(uGiro),0.);DI=normalize(cross(FR,cima));UP=cross(DI,FR);
  LUZ=normalize(-DI*.46+UP*.36-FR*1.0);
  vec3 alvo=vec3(0.,0.,T*.5)+DI*uCentro.x+UP*uCentro.y;float dist=6.5;OL=alvo-FR*dist;
  vec3 tot=vec3(0.);
  ivec2 pi=ivec2(px),bl=pi/uSS,su=pi-bl*uSS;uint gs=sem;sem=hs(uint(bl.x)*3u+uint(bl.y)*70001u);vec4 giro=vec4(rnd(),rnd(),rnd(),rnd());sem=gs;
  for(int i=0;i<uAm;i++){SQ=fract(giro+float((su.x+su.y*uSS)*uAm+i)*vec4(.8566749,.7338919,.6287067,.5385972));vec2 s=(px-.5+vec2(rnd(),rnd()))/uLado*2.-1.;
    vec3 m=alvo+(DI*s.x+UP*s.y)*uZoom;vec3 rd=normalize(m-OL);
    if(uMasc>0){float t=(T+.09-OL.z)/rd.z;vec2 g;for(int k=0;k<150;k++){g=cena(OL+rd*t,uMasc>1);if(g.x<.0008)break;t+=g.x;}float id=g.y>8.5?0.:g.y;vec3 q=OL+rd*t;tot+=vec3(id/8.,q.x+.5,q.y+.5);continue;}
    vec3 c=raio(OL,rd,uZoom*2./uLado);
    c*=uExp*(1.+.05*dot(s,vec2(-.6,.6)));
    tot+=srgb(ombro(c));}
  sai=vec4(tot/float(uAm),1.);}
`.replace(/uFitaX\(\)/g,'uFx').replace('uniform float uAbre,uCompF,uQueda,uPrega,uLinha,uFibra,uTrama; uniform vec2 uCentro;','uniform float uAbre,uCompF,uQueda,uPrega,uLinha,uFibra,uTrama; uniform vec2 uCentro; uniform float uFx,uMole,uPonta,uCab2;');

const COR={acafrao:'#f5b82e',urucum:'#f5814a',pau:'#a81e57',anil:'#2450a8',mate:'#17694a',jenipapo:'#12313a',algodao:'#e1eae8',claro:'#fbfcfb'};
const lin=h=>[1,3,5].map(i=>{const c=parseInt(h.slice(i,i+2),16)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4});
// desenho comum a todos os tamanhos
const BASE={fundo:'acafrao',lomb:'jenipapo',fita:'anil',ponto:'algodao',cab:'algodao',pag:'claro',
  listras:[['pau',.35],['algodao',.53],['urucum',.81],['mate',1]],
  passo:.0165,relevo:.42,cava:.50,pag_n:26,pontos:11,raioP:.0085,franjas:12,fita_l:.074,fx:.16,mole:.20,ponta:.03,meia:.235,dir:0,prega:1,compF:.078,abre:.85,queda:.22,linha:.45,fibra:1.25,trama:.48,
  alt:1.13,gro:.37,zoom:.915,cx:.012,cy:-.122,ox:-.29,oy:-.72,oz:1.05,giro:.02,exp:.985,am:6,ss:4};

async function abrir(){const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage();
  p.on('console',m=>m.type()==='error'&&console.log('[pág]',m.text()));
  await p.setContent('<canvas id=c width=256 height=256></canvas>');
  await p.evaluate(([VS,FS])=>{const c=document.getElementById('c'),g=c.getContext('webgl2',{antialias:false,preserveDrawingBuffer:true});
    const f=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(o));return o};
    const P=g.createProgram();g.attachShader(P,f(g.VERTEX_SHADER,VS));g.attachShader(P,f(g.FRAGMENT_SHADER,FS));g.linkProgram(P);if(!g.getProgramParameter(P,g.LINK_STATUS))throw Error(g.getProgramInfoLog(P));g.useProgram(P);
    const B=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,B);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);const a=g.getAttribLocation(P,'a');g.enableVertexAttribArray(a);g.vertexAttribPointer(a,2,g.FLOAT,false,0,0);
    window.G={g,P,u:n=>g.getUniformLocation(P,n)}},[VS,FS]);
  return {b,p}}

// desenha em ss× e reduz: devolve o PNG no lado pedido
async function foto(p,lado,o){const cfg={...BASE,...o};const C=n=>lin(COR[n]);
  await p.evaluate(({cfg,lado,cores,N})=>{const {g,u}=G;const f=(n,v)=>g.uniform1f(u(n),v);
    f('uPasso',cfg.passo);f('uRelevo',cfg.relevo);f('uCava',cfg.cava);f('uPag',cfg.pag_n);f('uPontos',cfg.pontos);f('uRaioP',cfg.raioP);f('uFranjas',cfg.franjas);f('uFita',cfg.fita_l);f('uFx',cfg.fx);f('uMeia',cfg.meia);f('uDir',cfg.dir);
    f('uMole',cfg.mole);f('uPonta',cfg.ponta);f('uAlt',cfg.alt);f('uPrega',cfg.prega);f('uCompF',cfg.compF);f('uAbre',cfg.abre);f('uQueda',cfg.queda);f('uFibra',cfg.fibra);f('uTrama',cfg.trama);f('uLinha',cfg.linha);f('uGro',cfg.gro);f('uZoom',cfg.zoom);f('uGiro',cfg.giro);f('uExp',cfg.expReal);g.uniform2f(u('uCentro'),cfg.cx,cfg.cy);g.uniform3f(u('uOlho'),cfg.ox,cfg.oy,cfg.oz);
    g.uniform1i(u('uAm'),cfg.am);g.uniform1i(u('uMasc'),cfg.masc||0);g.uniform1i(u('uSS'),cfg.ss);f('uLado',lado*cfg.ss);
    for(const k in cores)g.uniform3fv(u(k),cores[k]);g.uniform1i(u('uN'),N);g.uniform3fv(u('cL'),cfg._cl);g.uniform1fv(u('uL'),cfg._ul);
    const L=lado*cfg.ss;window.J={L,ss:cfg.ss,lado,soma:new Float32Array(lado*lado*3),fila:[]};
    for(let y=0;y<L;y+=256)for(let x=0;x<L;x+=256)J.fila.push([x,y])},
   {cfg:{...cfg,expReal:cfg.exp/1.27,_cl:Array.from({length:6},(_,i)=>C(cfg.listras[Math.min(i,cfg.listras.length-1)][0])).flat(),_ul:Array.from({length:6},(_,i)=>cfg.listras[Math.min(i,cfg.listras.length-1)][1])},lado,
    cores:{cFundo:C(cfg.fundo),cLomb:C(cfg.lomb),cFita:C(cfg.fita),cPonto:C(cfg.ponto),cPag:C(cfg.pag),cCab:C(cfg.cab)},N:cfg.listras.length});
  while(await p.evaluate(()=>{const {g,u}=G,b=new Uint8Array(256*256*4),t=performance.now();
    while(J.fila.length&&performance.now()-t<1000){const [x,y]=J.fila.shift();g.uniform2f(u('uOff'),x,y);g.drawArrays(g.TRIANGLES,0,3);g.readPixels(0,0,256,256,g.RGBA,g.UNSIGNED_BYTE,b);
      const w=Math.min(256,J.L-x),h=Math.min(256,J.L-y);for(let j=0;j<h;j++)for(let i=0;i<w;i++){const X=(x+i)/J.ss|0,Y=J.lado-1-((y+j)/J.ss|0),k=(Y*J.lado+X)*3,q=(j*256+i)*4;J.soma[k]+=b[q];J.soma[k+1]+=b[q+1];J.soma[k+2]+=b[q+2]}}
    return J.fila.length}));
  const b64=await p.evaluate((nit)=>{const n=J.lado,m=J.ss*J.ss,d=new Uint8Array(n*n*3),S=J.soma;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++)for(let k=0;k<3;k++){const a=(jj,ii)=>S[(Math.min(n-1,Math.max(0,jj))*n+Math.min(n-1,Math.max(0,ii)))*3+k]/m;let v=a(j,i);
      if(nit)v+=nit*(v-(a(j-1,i)+a(j+1,i)+a(j,i-1)+a(j,i+1))/4);d[(j*n+i)*3+k]=Math.max(0,Math.min(255,Math.round(v)))}
    let r='';for(let i=0;i<d.length;i+=30000)r+=String.fromCharCode(...d.subarray(i,i+30000));return btoa(r)},cfg.nit||0);
  return png(Buffer.from(b64,'base64'),lado)}
// PNG em RGB puro, sem canal de transparência (a loja da Apple recusa ícone com alfa)
function png(rgb,n){const z=zlib,L=n*3,cru=Buffer.alloc((L+1)*n);for(let y=0;y<n;y++){cru[y*(L+1)]=2;for(let x=0;x<L;x++)cru[y*(L+1)+1+x]=rgb[y*L+x]-(y?rgb[(y-1)*L+x]:0)&255}
  const bl=(t,d)=>{const o=Buffer.alloc(12+d.length);o.writeUInt32BE(d.length,0);o.write(t,4);d.copy(o,8);o.writeUInt32BE(z.crc32(o.subarray(4,8+d.length)),8+d.length);return o};
  const h=Buffer.alloc(13);h.writeUInt32BE(n,0);h.writeUInt32BE(n,4);h[8]=8;h[9]=2;return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),bl('IHDR',h),bl('IDAT',z.deflateSync(cru,{level:9})),bl('IEND',Buffer.alloc(0))])}
const grava=(u,n)=>fs.writeFileSync(path.resolve(AQUI,n),u);


// ---- peças finais: cada tamanho tem o seu fio, a sua costura e o seu miolo (menor = mais grosso)
const P={passo:.050,pontos:5,raioP:0,franjas:3,fita_l:.092,mole:.42,queda:.12,pag_n:3,fibra:0,meia:.265,relevo:.5,linha:.35,cava:.42,prega:0,gro:.41,alt:1.10,nit:.3,ss:8,am:2};
const D180={ss:4,am:6,passo:.036,franjas:6,pag_n:10,fibra:.6,raioP:.0125,pontos:8,mole:.28,fita_l:.080,relevo:.5,nit:.15};
const FINAIS=[
  // os de 192 e 512 já saem arredondados: o computador e o Android antigo mostram como estão
  ['livro-512.png',1024,{ss:4,am:3,reduz:512}],
  ['livro-mascara-512.png',512,{ss:4,am:3,zoom:1.06,cx:.010,cy:-.122,passo:.0215,franjas:10,pag_n:18,raioP:.010,pontos:10,fibra:1}],
  ['livro-192.png',192,{...D180,reduz:192}],
  ['livro-180.png',180,D180],
  ['livro-120.png',120,{ss:4,am:6,passo:.048,franjas:4,pag_n:7,fibra:.3,raioP:.015,pontos:7,mole:.34,relevo:.6,fita_l:.084,nit:.2}],
  ['livro-60.png',60,P],
  ['livro-32.png',32,{...P,passo:.03,relevo:.2,franjas:3,fita_l:.11,pag_n:1,meia:.31,linha:0,nit:.4}]];

/** Reduz, se preciso, e arredonda os cantos com fundo transparente. */
async function arredonda(b,png,n){const p=await b.newPage({viewport:{width:n,height:n}});
  await p.setContent(`<style>*{margin:0}body{background:none}img{display:block;width:100vw;height:100vh;border-radius:22.5%}</style><img src="data:image/png;base64,${png.toString('base64')}">`);
  const r=await p.screenshot({omitBackground:true});await p.close();return r}

(async()=>{const [modo,lado,...kv]=process.argv.slice(2);const {b,p}=await abrir();const t=Date.now();
  if(modo==='prova'){const o={};let saida='_prova.png';for(const s of kv){const i=s.indexOf('='),k=s.slice(0,i),v=s.slice(i+1);if(k==='saida')saida=v;else if(k==='listras')o.listras=v.split(',').map(z=>{const [c,f]=z.split(':');return [c,+f]});else o[k]=isNaN(+v)?v:+v}
    grava(await foto(p,+lado,{ss:2,am:4,...o}),saida);console.log(saida,((Date.now()-t)/1000).toFixed(1)+'s')}
  else{for(const [n,l,o] of FINAIS){if(modo&&!n.includes(modo))continue;const f=await foto(p,l,o);grava(o.reduz?await arredonda(b,f,o.reduz):f,n);console.log(n,((Date.now()-t)/1000).toFixed(1)+'s')}}
  await b.close()})().catch(e=>{console.error(e);process.exit(1)});
