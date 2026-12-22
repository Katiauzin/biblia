"""Desenha o pano do app em public/pano: trama.png e dobras.png vão por cima das cores,
franja.png recorta a ponta e fios.png recorta os fios soltos do tear.
Uso: python3 scripts/pano.py (precisa de numpy e Pillow; só para quem quiser mudar o desenho, a montagem do app não usa)."""
import numpy as np, sys
from PIL import Image
def ruido(h,w,k,rng):
    f=np.fft.fft2(rng.standard_normal((h,w))); y=np.fft.fftfreq(h)[:,None]*h; x=np.fft.fftfreq(w)[None,:]*w
    r=np.real(np.fft.ifft2(f*np.exp(-((x/k[0])**2+(y/k[1])**2)))); return (r-r.mean())/r.std()
def trama(fu=20,fv=24,lado=160,ss=5,semente=7):
    """fu fios em pé (a cor da listra) e fv deitados (um fio claro só, que atravessa todas as cores)."""
    rng=np.random.default_rng(semente); n=lado*ss; Y,X=np.mgrid[0:n,0:n].astype(float)
    pu,pv=n/fu,n/fv
    X+=ruido(n,n,(fu*.45,fv*.18),rng)*pu*.07; Y+=ruido(n,n,(fu*.18,fv*.45),rng)*pv*.07
    i=np.floor(X/pu).astype(int)%fu; j=np.floor(Y/pv).astype(int)%fv; u=(X/pu)%1-.5; v=(Y/pv)%1-.5
    # o fio em pé passa por cima de um e por baixo do outro; por cima ele estufa e cobre quase tudo
    cima=(i+j)%2==0
    larg=np.where(cima,.56,.34); 
    def corpo(a,meia): return np.sqrt(np.clip(1-(a/meia)**2,0,1))
    arcoU=np.cos(np.clip(v/.8,-1,1)*np.pi/2); arcoV=np.cos(np.clip(u/.62,-1,1)*np.pi/2)
    hU=np.where(cima,.35+.65*corpo(u,.53)*arcoU**.5,.30*corpo(u,.5))
    hV=np.where(cima,0,.25+.62*corpo(v,.44)*arcoV**.6)
    deit=(~cima)&(hV>hU); h=np.maximum(hU,hV)
    # torção do fio: riscos finos em diagonal
    tU=np.sin((v*2.2+u*1.3)*2*np.pi); tV=np.sin((u*2.6-v*1.2)*2*np.pi)
    tufo=ruido(n,n,(fu*6,fv*6),rng)
    luz=np.where(deit,-v*.45+tV*.05,-u*.30-v*.10+tU*.055)
    c=h+luz+tufo*.045+rng.normal(0,.05,fu)[i]*(~deit)+rng.normal(0,.05,fv)[j]*deit
    c=c.reshape(lado,ss,lado,ss).mean((1,3)); d=deit.astype(float).reshape(lado,ss,lado,ss).mean((1,3))
    s=(c-np.median(c[d<.5])); 
    # compõe: primeiro o fio deitado (claro, meio transparente), depois sombra e luz
    fio=np.array([236,240,226.])/255; A=d*.30; C=np.ones(c.shape+(3,))*fio
    L=np.where(s>0,1.,.0)[...,None]*np.ones(3)+np.where(s>0,0,1.)[...,None]*np.array([10,16,30])/255*.6
    AL=np.where(s>0,np.clip(s*.42,0,.34),np.clip(-s*.80,0,.60))
    O=AL+A*(1-AL); K=(L*AL[...,None]+C*(A*(1-AL))[...,None])/np.maximum(O,1e-6)[...,None]
    return np.dstack([K,O])
def dobras(w=260,h=64,semente=5):
    rng=np.random.default_rng(semente); y,x=np.mgrid[0:h,0:w].astype(float); x/=w; y/=h
    z=np.zeros((h,w)); 
    for c,l,a,t in [(c+q,l,a,t) for q in (-1,0,1) for c,l,a,t in [(.07,.035,.8,.02),(.19,.05,1,-.03),(.33,.04,.75,.03),(.46,.06,1.1,-.015),(.61,.04,.85,.03),(.74,.055,1.05,-.03),(.90,.045,.9,.02)]]:
        z+=a*np.exp(-((x-c-t*y)/(l*(.75+.5*y)))**2)*(.55+.45*y)
    g=(np.roll(z,-1,1)-np.roll(z,1,1))/2*w/9; s=-g*.16+(z-z.mean())*.10
    a=np.where(s>0,np.clip(s*.62,0,.30),np.clip(-s*1.15,0,.46)); C=np.where(s>0,1.,0.)[...,None]*np.ones(3)+np.where(s>0,0,1.)[...,None]*np.array([10,16,30])/255*.5
    return np.dstack([C,a])
def franja(w=192,h=60,ss=4,semente=11,passo=12):
    """Fios soltos amarrados de dois em dois, com pontas de tamanhos diferentes."""
    rng=np.random.default_rng(semente); W,H=w*ss,h*ss; y,x=np.mgrid[0:H,0:W].astype(float); x/=ss; y/=ss; m=np.zeros((H,W)); n=w//passo
    for k in range(n):
        for lado in (-1,0,1):
            fim=h*(.80+rng.uniform(-.16,.18)); f=rng.uniform(0,6.28); t=np.clip(y/h,0,1)
            nó=np.exp(-((y-h*.22)/(h*.10))**2)
            c=(k+.5)*passo+lado*(passo*.29)*(1-nó*.75)*(1+.25*t)+np.sin(t*4+f)*.9*t
            e=1.75+.5*nó-.5*t
            for q in (-w,0,w): m=np.maximum(m,np.clip((e-np.abs(x-c-q))*1.6+.5,0,1)*np.clip((fim-y)*.8,0,1))
    m[:int(ss*2)]=1
    m=m.reshape(h,ss,w,ss).mean((1,3)); return np.dstack([np.zeros((h,w,3)),m])
def fios(w=39,h=48,semente=4):
    """Três fios torcidos, a 13 px um do outro: a transparência faz o relevo, e a cor vem da tela."""
    rng=np.random.default_rng(semente); ss=8; W,H=w*ss,h*ss; y,x=np.mgrid[0:H,0:W].astype(float); x/=ss; y/=ss; m=np.zeros((H,W))
    for k in range(3):
        f=rng.uniform(0,6.28); c=k*13+11.4+np.sin(y/h*2*np.pi+f)*.35; a=(x-c)/1.5
        corpo=np.sqrt(np.clip(1-a**2,0,1)); torc=.5+.5*np.sin((y/4+a*.42)*2*np.pi+f)
        m=np.maximum(m,np.where(np.abs(a)<1,corpo**.5*(.45+.55*torc),0))
    return np.dstack([np.zeros((h*4,w*4,3)),m.reshape(h*4,2,w*4,2).mean((1,3))])
def salvar(im,nome,cores=0):
    a=Image.fromarray((np.clip(im,0,1)*255).round().astype(np.uint8),'RGBA')
    if cores: a=a.quantize(cores,method=Image.Quantize.FASTOCTREE,dither=0)
    a.save(nome,optimize=True)
d=sys.argv[1] if len(sys.argv)>1 else 'public/pano'
salvar(trama(),f'{d}/trama.png',96); salvar(dobras(),f'{d}/dobras.png'); salvar(franja(),f'{d}/franja.png',24); salvar(fios(),f'{d}/fios.png',24)
