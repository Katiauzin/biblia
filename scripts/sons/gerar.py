#!/usr/bin/env python3
"""
Gera todos os sons do Grão a Grão, do zero. Nada aqui vem de gravação nem de amostra de outra pessoa:
cada som é calculado a partir da física de três coisas do ateliê de tecer.

  madeira   barra de marimba, batida com baqueta de lã (modos de vibração da barra)
  corda     corda dedilhada (Karplus-Strong, com ponto do dedo e caixa de madeira)
  pano      ruído filtrado em grãos: tecido, linha que passa e lançadeira do tear

Todos usam as notas ré, mi, fá sustenido, lá e si, na mesma salinha. Por isso podem se cruzar sem brigar.

Como usar (precisa do ffmpeg):
  python3 -m venv /tmp/sons
  /tmp/sons/bin/pip install numpy scipy
  /tmp/sons/bin/python scripts/sons/gerar.py                    os efeitos, em public/sons, e a tabela de medidas
  /tmp/sons/bin/python scripts/sons/gerar.py --musica PASTA     também a música dos vídeos, em wav e m4a
  /tmp/sons/bin/python scripts/sons/gerar.py --wav PASTA        também uma cópia sem perda de cada efeito
  /tmp/sons/bin/python scripts/sons/gerar.py --so certo nivel   só estes efeitos

Para mudar um som, mexa na função com o nome dele. Os números de volume saem iguais sozinhos: `acabar` põe cada um
no mesmo volume. O sorteio tem semente fixa, então rodar de novo dá sempre os mesmos arquivos.
"""
import argparse
import subprocess
import sys
import tempfile
import wave
import zlib
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.signal import butter, fftconvolve, lfilter, resample_poly, sosfilt

SR = 44100
RAIZ = Path(__file__).resolve().parents[2]
#: Volume de cada efeito: o maior valor de uma janela de 0,4 s, em LUFS. A janela de 3 s não serve para um toque de 0,15 s.
ALVO = -20.0
#: Pico máximo, em dBFS, já depois de comprimir em AAC, que sempre acrescenta um pouco nas batidas secas.
PICO = -3.0
#: O que cabe em cada arquivo.
MAX_BYTES = 20 * 1024

NOTA = {n: i for i, n in enumerate(["do", "do#", "re", "re#", "mi", "fa", "fa#", "sol", "sol#", "la", "la#", "si"])}


def hz(nome):
    """'la4' é 440 Hz."""
    return 440.0 * 2 ** ((NOTA[nome[:-1]] - 9) / 12 + int(nome[-1]) - 4)


def db(x):
    return 10 ** (x / 20)


def sorteio(nome):
    return np.random.default_rng(zlib.crc32(nome.encode()))


def tempo(s):
    return np.arange(int(round(s * SR))) / SR


# ---------------------------------------------------------------- madeira

def baqueta(dureza, f=587.33):
    """
    A força da baqueta na barra: um empurrão curto e redondo. Lã macia encosta por mais tempo e tira o brilho.
    Barra aguda é mais leve e devolve a baqueta mais cedo.
    """
    n = int(SR * (1.5e-3 - 1.0e-3 * dureza) * (587.33 / f) ** 0.35)
    return np.sin(np.pi * np.arange(n + 1) / n).clip(0) ** 1.5


def barra(rng, f, forca=0.6, dura=1.1, dureza=0.85, solta=1.0):
    """
    Barra de marimba. Os modos de uma barra escavada ficam perto de 1, 4 e 10 vezes a nota. O tubo embaixo dela dobra
    o primeiro modo em dois quase iguais, que somem em tempos diferentes. `solta` menor que 1 é a mão abafando.
    """
    k = (587.33 / f) ** 0.55
    modos = [  # vezes a nota, quanto, quantos segundos até sumir (60 dB)
        (1.0000, 1.00, dura * k * solta),
        (1.0016, 0.35, dura * k * solta * 0.45),
        (3.984, 0.85, 0.3 * k * solta**0.4),
        (9.87, 0.5, 0.1 * k),
        (17.6, 0.2, 0.045 * k),
    ]
    t = tempo(max(0.12, min(4.5, max(m[2] for m in modos) * 1.15)))
    som = np.zeros_like(t)
    for vezes, quanto, some in modos:
        fm = f * vezes
        if fm < 15000:
            som += quanto * np.sin(2 * np.pi * fm * t) * np.exp(-6.908 * t / some)
    som = fftconvolve(som, baqueta(dureza, f))[: t.size]
    som /= np.abs(som).max()
    # A lã batendo e a caixa de madeira que responde por baixo.
    m = min(t.size, int(0.09 * SR))
    la = sosfilt(butter(2, [300, 900 + 4200 * dureza], "band", fs=SR, output="sos"), rng.standard_normal(m)) * np.exp(-t[:m] / 0.007) * np.minimum(1, t[:m] / 0.0012)
    caixa = sum(a * np.sin(2 * np.pi * c * t[:m]) * np.exp(-t[:m] / 0.014) for c, a in ((212, 1), (347, 0.6)))
    som[:m] += (0.08 + 0.2 * dureza) * la / np.abs(la).max() + 0.13 * caixa
    return forca * som


def madeira(rng, f, forca=0.6, some=0.07):
    """Peça do tear batendo: barra comum, sem afinar os modos, e curta."""
    t = tempo(some * 2.2)
    som = sum(a * np.sin(2 * np.pi * f * v * t) * np.exp(-6.908 * t / (some * d)) for v, a, d in ((1, 1, 1), (2.756, 0.55, 0.55), (5.404, 0.28, 0.32)) if f * v < 15000)
    som = fftconvolve(som, baqueta(0.9))[: t.size]
    som /= np.abs(som).max()
    grao = sosfilt(butter(2, [900, 5200], "band", fs=SR, output="sos"), rng.standard_normal(t.size)) * np.exp(-t / 0.004) * np.minimum(1, t / 0.0006)
    return forca * (som + 0.12 * grao / np.abs(grao).max())


# ---------------------------------------------------------------- corda

def corda(rng, f, forca=0.6, dura=2.2, brilho=0.5, ponto=0.19):
    """Karplus-Strong: um puxão que dá voltas em um fio, perdendo brilho a cada volta. `ponto` é onde o dedo puxa."""
    n = int(SR * min(5.0, dura * 1.1))
    volta = SR / f
    # O puxão: ruído já arredondado pela polpa do dedo, com uma volta de comprimento.
    p = int(volta)
    puxao = rng.standard_normal(p) * 0.55 + np.interp(np.arange(p), [0, p * ponto, p - 1], [0, 1.6, -1.6])
    corte = min(9000, 700 + 5200 * brilho + 1.2 * f)
    puxao = sosfilt(butter(1, corte, fs=SR, output="sos"), np.r_[puxao, np.zeros(p)])
    puxao[p:] *= np.linspace(1, 0, p) ** 2
    x = np.zeros(n)
    x[: 2 * p] = puxao[: min(2 * p, n)]
    casa = max(1, int(round(volta * ponto)))
    x[casa:] -= 0.75 * x[:-casa]
    x[: 3 * p] -= x[: 3 * p].mean()
    # O laço: perda por volta (três pontos, sem mudar a afinação) e o pedaço de amostra que falta para afinar.
    s = 0.80 + 0.17 * brilho
    ganho = 10 ** (-3 / (f * dura))
    perda = ganho * np.array([(1 - s) / 2, s, (1 - s) / 2])
    d = volta - 1
    m = int(np.floor(d - 1))
    q = d - m
    lagrange = np.array([-(q - 1) * (q - 2) * (q - 3) / 6, q * (q - 2) * (q - 3) / 2, -q * (q - 1) * (q - 3) / 2, q * (q - 1) * (q - 2) / 6])
    h = np.convolve(perda, lagrange)
    a = np.zeros(m + h.size)
    a[0] = 1
    a[m:] -= h
    y = lfilter([1.0], a, x)
    # A caixa da viola.
    corpo = sum(q2 * lfilter(*ressoa(c, larg), y) for c, larg, q2 in ((196, 34, 0.5), (392, 60, 0.42), (760, 130, 0.3)))
    y = 0.8 * y + corpo
    y /= np.abs(y).max()
    sobe = int(0.0012 * SR)
    y[:sobe] *= np.sin(np.linspace(0, np.pi / 2, sobe)) ** 2
    return forca * y


def ressoa(f, largura):
    """Uma ressonância com ganho 1 no centro."""
    r = np.exp(-np.pi * largura / SR)
    w = 2 * np.pi * f / SR
    b = np.array([1, 0, -1]) * (1 - r * r) / 2
    return b, np.array([1, -2 * r * np.cos(w), r * r])


def viola(rng, f, forca=0.6, dura=2.2, brilho=0.5):
    """Duas cordas para cada nota, quase iguais, como na viola."""
    um = corda(rng, f * 2 ** (1.6 / 1200), forca, dura, brilho)
    dois = corda(rng, f * 2 ** (-1.9 / 1200), forca * 0.55, dura * 0.9, brilho * 0.9, 0.23)
    som = np.zeros(max(um.size, dois.size + int(0.004 * SR)))
    som[: um.size] += um
    i = int(0.004 * SR)
    som[i : i + dois.size] += dois
    return som


def abafar(som, depois, em=0.12):
    """A mão que pousa nas cordas quando o acorde muda, para o de antes não embolar com o novo."""
    i, n = int(depois * SR), int(em * SR)
    if i >= som.size:
        return som
    som = som[: i + n].copy()
    som[i:] *= np.cos(np.linspace(0, np.pi / 2, som.size - i)) ** 2
    return som


# ---------------------------------------------------------------- pano

def pano(rng, dur, caminho, graos=900, aspero=0.6, formato=(0.3, 0.7), notas=()):
    """
    Tecido roçando. `caminho` são as frequências por onde o som passa. `graos` é quantos fiapos encostam por segundo.
    `formato` é quando ele chega ao máximo e o quanto demora a sair. `notas` fazem o ruído cantar de leve na escala.
    """
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    ruido = rng.standard_normal(n)
    # Pente de filtros: o peso de cada um segue o caminho.
    centros = np.geomspace(350, 9000, 16)
    onde = np.interp(t, np.linspace(0, 1, len(caminho)), np.log2(caminho))
    som = np.zeros(n)
    for c in centros:
        peso = np.exp(-0.5 * ((np.log2(c) - onde) / 0.42) ** 2)
        som += peso * sosfilt(butter(1, [c / 1.16, min(c * 1.16, 20000)], "band", fs=SR, output="sos"), ruido) / c**0.2
    fiapos = (rng.random(n) < graos / SR) * rng.uniform(0.3, 1, n)
    trama = fftconvolve(fiapos, np.exp(-np.arange(int(0.012 * SR)) / (0.0022 * SR)))[:n]
    trama = gaussian_filter1d(trama, 0.0006 * SR)
    som *= (1 - aspero) + aspero * trama / (trama.mean() + 1e-9)
    for f in notas:
        som += 0.5 * lfilter(*ressoa(f, 14), som) * 3
    pico, cauda = formato
    envelope = np.where(t < pico, np.sin(np.pi / 2 * t / pico) ** 2, np.cos(np.pi / 2 * np.clip((t - pico) / min(cauda, 1 - pico), 0, 1)) ** 2)
    som *= envelope
    return som / np.abs(som).max()


def lancadeira(rng, forca=0.5, dur=0.2, f=440):
    """A lançadeira corre pelo tear e bate do outro lado."""
    corre = pano(rng, dur, (700, 2300, 1500), graos=1500, aspero=0.35, formato=(0.62, 0.38))
    bate = madeira(rng, f, 0.75, 0.06)
    i = int(dur * 0.8 * SR)
    som = np.zeros(max(corre.size, i + bate.size))
    som[: corre.size] += 0.5 * corre
    som[i : i + bate.size] += bate
    return forca * som


def sopro(f, dur, forca=0.1, sobe=0.5, desce=0.8, fase=0.0):
    """Corda de arco bem ao fundo: poucos harmônicos, entrada e saída lentas. Dá chão ao acorde."""
    t = tempo(dur)
    som = np.zeros_like(t)
    for desvio, l in ((-3.1, 0.0), (2.7, 1.7)):
        fv = f * 2 ** (desvio / 1200)
        for h in range(1, 7):
            if fv * h < 4200:
                som += np.sin(2 * np.pi * fv * h * t + l * h + fase) / h**1.9
    env = np.minimum(1, t / sobe) * np.minimum(1, (dur - t) / desce)
    env = np.sin(np.pi / 2 * np.clip(env, 0, 1)) ** 2
    return forca * som * env / 2


# ---------------------------------------------------------------- a sala e a mesa de som

def sala(semente, some=0.5, antes=0.006, brilho=0.45):
    """O eco curto de um ateliê pequeno: algumas paredes e uma nuvem que some, com o agudo sumindo antes."""
    rng = sorteio(semente)
    n = int(some * 1.3 * SR)
    t = np.arange(n) / SR
    ir = np.zeros(n)
    for faixa, vezes in (((120, 700), 1.0), ((700, 2600), 0.82), ((2600, 9000), brilho)):
        r = sosfilt(butter(2, faixa, "band", fs=SR, output="sos"), rng.standard_normal(n))
        ir += r / np.sqrt((r**2).mean()) * np.exp(-6.908 * t / (some * vezes)) * vezes
    ir *= np.minimum(1, t / 0.012)
    ir /= np.sqrt((ir**2).sum())
    paredes = np.zeros(n)
    for _ in range(9):
        paredes[int(rng.uniform(0.004, 0.034) * SR)] += rng.choice([-1, 1]) * rng.uniform(0.15, 0.4)
    paredes = sosfilt(butter(1, 4200, fs=SR, output="sos"), paredes)
    atraso = int(antes * SR)
    return np.r_[np.zeros(atraso), ir + 0.6 * paredes]


class Mesa:
    """Um canal e uma linha do tempo, em segundos."""

    def __init__(self, nome, dur):
        self.rng = sorteio(nome)
        self.dur = dur
        # Um fio de silêncio antes de tudo: o AAC borra a batida um pouco para trás, e a ponta precisa ser zero.
        self.antes = 0.003
        self.som = np.zeros(int((dur + 1) * SR))

    def poe(self, som, quando=0.0, ganho=1.0):
        i = int(round((quando + self.antes) * SR))
        som = som[: self.som.size - i]
        self.som[i : i + som.size] += ganho * som

    def barra(self, nota, quando, forca=0.6, **k):
        self.poe(barra(self.rng, hz(nota), forca, **k), quando)

    def viola(self, notas, quando, forca=0.4, passo=0.018, ate=9.0, **k):
        for i, nota in enumerate(notas):
            self.poe(abafar(viola(self.rng, hz(nota), forca * (0.94**i), **k), ate - quando - i * passo), quando + i * passo)

    def pronto(self, folga, eco=0.19):
        x = self.som + eco * fftconvolve(self.som, sala("ateliê"))[: self.som.size]
        return acabar(x, self.dur, folga)


def kfiltro(x):
    """O filtro da norma ITU-R BS.1770, a do LUFS, para 44,1 kHz."""
    f0, g, q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    k = np.tan(np.pi * f0 / SR)
    vh = 10 ** (g / 20)
    vb = vh**0.4996667741545416
    a0 = 1 + k / q + k * k
    x = lfilter([(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], x)
    f0, q = 38.13547087602444, 0.5003270373238773
    k = np.tan(np.pi * f0 / SR)
    a0 = 1 + k / q + k * k
    return lfilter([1, -2, 1], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], x)


def lufs(x, janela=0.4):
    """O trecho mais alto, em uma janela de `janela` segundos. Aceita um canal ou dois (linhas)."""
    n = int(janela * SR)
    total = 0
    for canal in np.atleast_2d(x):
        z = kfiltro(np.r_[np.zeros(n), canal, np.zeros(n)])
        soma = np.cumsum(np.r_[0, z * z])
        total = total + (soma[n:] - soma[:-n]) / n
    return -0.691 + 10 * np.log10(total.max() + 1e-12)


def pico_real(x):
    """O pico entre as amostras também conta: é o que o alto-falante faz."""
    return 20 * np.log10(np.abs(resample_poly(np.atleast_2d(x), 4, 1, axis=1)).max() + 1e-12)


def segurar(x, teto):
    """Segura os picos sem distorcer: abaixa o volume um pouco antes e solta devagar."""
    alto = np.abs(np.atleast_2d(x)).max(axis=0)
    n = int(0.0015 * SR)
    ganho = np.minimum(1, teto / np.maximum(maximum_filter1d(alto, 2 * n + 1), 1e-9))
    return x * np.minimum(ganho, gaussian_filter1d(ganho, n / 2))


def clarear(x, quanto, corte=1500):
    """Levanta o agudo em `quanto` dB. A baqueta de lã e a corda de náilon são escuras, e o celular precisa do ataque."""
    a, w = 10 ** (quanto / 40), 2 * np.pi * corte / SR
    c, r = np.cos(w), 2 * np.sqrt(a) * np.sin(w) / np.sqrt(2)
    b = np.array([a * ((a + 1) + (a - 1) * c + r), -2 * a * ((a - 1) + (a + 1) * c), a * ((a + 1) + (a - 1) * c - r)])
    d = np.array([(a + 1) - (a - 1) * c + r, 2 * ((a - 1) - (a + 1) * c), (a + 1) - (a - 1) * c - r])
    return lfilter(b / d[0], d / d[0], x)


def acabar(x, dur, folga):
    """Corta no tempo certo, limpa o grave que o celular não toca, tira os cliques das pontas e acerta o volume."""
    n = int(dur * SR)
    x = clarear(sosfilt(butter(2, 120, "high", fs=SR, output="sos"), x)[:n], 4)
    sai = int(min(0.45 * dur, 0.6) * SR)
    x[-sai:] *= np.cos(np.linspace(0, np.pi / 2, sai)) ** 2
    entra = int(0.0008 * SR)
    x[:entra] *= np.sin(np.linspace(0, np.pi / 2, entra)) ** 2
    for _ in range(6):
        x = x * db(ALVO - lufs(x))
        x = segurar(x, db(PICO - folga))
    return x


# ---------------------------------------------------------------- os efeitos

def toque(m):
    """A peça escolhida: baqueta que encosta e fica, com um roçar de pano."""
    m.barra("la4", 0, 0.8, solta=0.22, dureza=0.85)
    m.poe(pano(m.rng, 0.05, (1500, 3200), graos=1800, formato=(0.2, 0.8)), 0, 0.14)


def certo(m):
    """Ré e lá, subindo: aberto, sem alarde."""
    m.barra("re5", 0, 0.62)
    m.barra("la5", 0.09, 0.72)
    m.viola(["re4", "la4"], 0.09, 0.3, dura=1.0, brilho=0.7)


def quase(m):
    """Si e lá, baixinho e com baqueta macia. Para no quinto grau, que pede para seguir. Não é queda."""
    m.barra("si4", 0, 0.5, dureza=0.15, dura=0.8)
    m.barra("la4", 0.16, 0.56, dureza=0.12, dura=0.95)
    m.viola(["la3", "mi4"], 0.165, 0.24, dura=1.0, brilho=0.2)
    m.poe(pano(m.rng, 0.24, (900, 1500, 800), formato=(0.45, 0.55)), 0.02, 0.05)


def junta(m):
    """Três fios que se encontram: fá sustenido, lá e ré, quase juntos."""
    m.poe(pano(m.rng, 0.15, (1200, 3400), graos=1400, formato=(0.75, 0.25)), 0, 0.12)
    m.barra("fa#5", 0.03, 0.5)
    m.barra("la5", 0.1, 0.55)
    m.barra("re6", 0.17, 0.66)
    m.viola(["re4", "la4", "fa#5"], 0.168, 0.28, passo=0.012, dura=1.3, brilho=0.75)


def costura(m):
    """A linha atravessa o pano e estica."""
    m.poe(pano(m.rng, 0.34, (1300, 2200, 5200), graos=520, aspero=0.85, formato=(0.7, 0.3), notas=(hz("re5"), hz("la5"), hz("re6"))), 0, 0.62)
    m.poe(corda(m.rng, hz("la5"), 0.42, 0.42, 0.65, 0.12), 0.27)
    m.poe(corda(m.rng, hz("re5"), 0.3, 0.42, 0.5, 0.2), 0.275)


def licao(m):
    """A lançadeira passa e o motivo sobe até o ré, sobre o acorde da viola."""
    m.poe(lancadeira(m.rng, 0.34, 0.19), 0)
    m.barra("re5", 0.17, 0.5)
    m.barra("fa#5", 0.31, 0.52)
    m.barra("la5", 0.45, 0.56)
    m.barra("re6", 0.66, 0.72, dura=1.4)
    m.barra("fa#5", 0.665, 0.34, dura=1.4)
    m.viola(["re3", "la3", "re4", "fa#4", "la4"], 0.645, 0.34, dura=2.4, brilho=0.7)
    m.poe(madeira(m.rng, 293.7, 0.22), 0.655)
    m.poe(sopro(hz("re4"), 1.3, 0.07, 0.25, 0.8), 0.68)
    m.poe(sopro(hz("la4"), 1.3, 0.055, 0.25, 0.8), 0.68)


def nivel(m):
    """O pano se abre no acorde de sol e chega ao de ré: a cadência do amém. A marimba sobe e brilha em cima."""
    m.antes = 0.024
    m.poe(pano(m.rng, 0.95, (600, 1500, 3600), graos=1100, aspero=0.5, formato=(0.88, 0.12), notas=(hz("re5"), hz("la5"))), 0, 0.1)
    m.viola(["sol3", "re4", "si4", "re5", "la5"], 0, 0.34, passo=0.05, ate=0.92, dura=2.0, brilho=0.7)
    for nota, quando, forca in (("si4", 0.0, 0.4), ("re5", 0.25, 0.44), ("mi5", 0.42, 0.48), ("la5", 0.59, 0.52), ("si5", 0.76, 0.56)):
        m.barra(nota, quando, forca)
    m.viola(["re3", "la3", "re4", "fa#4", "la4", "mi5", "la5"], 0.92, 0.36, passo=0.032, dura=3.2, brilho=0.75)
    m.barra("re6", 0.95, 0.74, dura=1.9)
    m.barra("la5", 0.955, 0.46, dura=1.9)
    m.barra("re5", 0.96, 0.4, dura=1.9)
    m.poe(madeira(m.rng, 293.7, 0.2), 0.95)
    for nota, quando, forca in (("fa#6", 1.2, 0.3), ("la5", 1.37, 0.26), ("re6", 1.54, 0.24), ("fa#6", 1.71, 0.16)):
        m.barra(nota, quando, forca, dura=1.6, dureza=0.6)
    for nota, forca in (("re4", 0.09), ("la4", 0.08), ("re5", 0.06), ("fa#5", 0.045)):
        m.poe(sopro(hz(nota), 2.1, forca, 0.45, 1.3), 0.88)


def medalha(m):
    """Um botão que prende e três notas altas, ligeiras."""
    m.poe(madeira(m.rng, 587.3, 0.34, 0.05), 0)
    m.poe(pano(m.rng, 0.1, (2200, 4200), graos=1500, formato=(0.3, 0.7)), 0.005, 0.1)
    m.barra("la5", 0.08, 0.52)
    m.barra("re6", 0.17, 0.58)
    m.barra("fa#6", 0.26, 0.62, dura=1.7)
    m.barra("la5", 0.265, 0.34, dura=1.5)
    m.viola(["re4", "la4", "re5", "fa#5"], 0.25, 0.32, passo=0.02, dura=1.9, brilho=0.8)
    m.barra("re6", 0.47, 0.26, dura=1.6, dureza=0.55)


def contagem(m):
    """O tique do tear: madeira pequena e seca, no lá."""
    m.poe(madeira(m.rng, hz("la5"), 0.8, 0.085), 0)
    m.poe(madeira(m.rng, hz("la4"), 0.4, 0.1), 0.0005)


def comeca(m):
    """O tear acorda, dois passos e a lançadeira, e a porta abre em lá, ré e lá."""
    m.poe(madeira(m.rng, 293.7, 0.42, 0.09), 0)
    m.poe(madeira(m.rng, 440, 0.42, 0.08), 0.16)
    m.poe(lancadeira(m.rng, 0.3, 0.2, 587.3), 0.16)
    m.barra("la4", 0.36, 0.52)
    m.barra("re5", 0.47, 0.58)
    m.barra("la5", 0.58, 0.68, dura=1.3)
    m.viola(["re4", "la4", "re5"], 0.575, 0.3, passo=0.014, dura=1.6, brilho=0.7)


def fim(m):
    """A peça saiu do tear: a melodia desce com calma e pousa no ré, com o acorde inteiro."""
    m.poe(lancadeira(m.rng, 0.26, 0.17), 0)
    for nota, quando, forca in (("la5", 0.16, 0.56), ("fa#5", 0.33, 0.52), ("mi5", 0.5, 0.5)):
        m.barra(nota, quando, forca)
    m.barra("re5", 0.72, 0.64, dura=1.8)
    m.barra("la5", 0.9, 0.34, dura=1.7, dureza=0.6)
    m.barra("re6", 1.08, 0.3, dura=1.7, dureza=0.55)
    m.viola(["re3", "la3", "re4", "fa#4", "la4", "re5"], 0.7, 0.36, passo=0.026, dura=2.8, brilho=0.62)
    m.poe(sopro(hz("re4"), 1.7, 0.05, 0.35, 1.1), 0.72)
    m.poe(sopro(hz("fa#4"), 1.7, 0.03, 0.35, 1.1), 0.72)


#: Duração em segundos e taxa do AAC, em kbit/s. Os mais longos levam taxa menor para caber em 20 KB.
EFEITOS = {
    toque: (0.2, 160),
    certo: (0.75, 144),
    quase: (0.8, 144),
    junta: (0.95, 128),
    costura: (0.55, 176),
    licao: (2.0, 72),
    nivel: (3.0, 48),
    medalha: (1.4, 104),
    contagem: (0.16, 160),
    comeca: (1.2, 112),
    fim: (2.4, 60),
}


# ---------------------------------------------------------------- a música

#: Amostras por batida, quase 72 por minuto. Múltiplo de 16, para as 64 batidas darem um número inteiro de blocos de
#: 1024 amostras do AAC: assim o m4a também fecha o laço sem sobra no fim.
BATIDA = 36752
COMPASSOS = 16
ACORDES = [
    ("re2", "la2 re3 fa#3 la3 mi4"), ("si2", "fa#3 la3 si3 re4 fa#4"), ("sol2", "re3 sol3 si3 re4 la4"), ("la2", "mi3 la3 re4 mi4 la4"),
    ("re2", "la2 re3 fa#3 la3 fa#4"), ("si2", "fa#3 la3 re4 fa#4 la4"), ("mi3", "si3 re4 mi4 sol4 si4"), ("la2", "mi3 la3 do#4 mi4 la4"),
    ("sol2", "re3 sol3 si3 re4 fa#4"), ("fa#2", "re3 la3 re4 fa#4 la4"), ("mi3", "si3 re4 mi4 sol4 si4"), ("si2", "fa#3 la3 si3 re4 fa#4"),
    ("sol2", "re3 sol3 si3 re4 la4"), ("la2", "mi3 la3 do#4 mi4 si4"), ("re2", "la2 re3 fa#3 la3 mi4"), ("re2", "la2 re3 sol3 la3 mi4"),
]
#: A melodia: nota e quantas batidas. O hífen é silêncio.
MELODIA = """
fa#5 1.5 mi5 .5 re5 1 la4 1 | si4 1.5 re5 .5 la4 2 | si4 1 re5 1 mi5 1 fa#5 1 | mi5 3 - 1
fa#5 1.5 la5 .5 fa#5 1 mi5 1 | re5 1.5 mi5 .5 si4 2 | mi5 1 sol5 1 fa#5 1 re5 1 | mi5 3 la4 .5 re5 .5
si5 1.5 la5 .5 fa#5 1 re5 1 | la5 1.5 fa#5 .5 re5 1 mi5 1 | sol5 1 fa#5 .5 mi5 .5 si4 1 mi5 1 | fa#5 2 re5 1 si4 1
si4 1 re5 1 sol5 1 fa#5 1 | mi5 1.5 do#5 .5 mi5 1 la5 1 | fa#5 1.5 mi5 .5 re5 2 | - 2 la4 .5 si4 .5 re5 .5 mi5 .5
"""


class Roda:
    """Dois canais em círculo: o que passa do fim cai no começo. Assim a cauda da última nota já está na primeira."""

    def __init__(self):
        self.n = BATIDA * 4 * COMPASSOS
        self.seco = np.zeros((2, self.n))
        self.eco = np.zeros((2, self.n))

    def poe(self, som, batida, ganho=1.0, lado=0.0, eco=0.2, atraso=0.0):
        """`lado` vai de -1 (esquerda) a 1 (direita)."""
        i = int(round(batida * BATIDA + atraso * SR))
        onde = (i + np.arange(som.size)) % self.n
        ang = (lado + 1) * np.pi / 4
        for c, g in enumerate((np.cos(ang), np.sin(ang))):
            np.add.at(self.seco[c], onde, som * ganho * g)
            np.add.at(self.eco[c], onde, som * ganho * eco * (0.7 * g + 0.3 * 0.707))

    def pronto(self):
        saida = np.empty_like(self.seco)
        for c in range(2):
            ir = sala(f"nave {c}", some=1.5, antes=0.018, brilho=0.4)
            ir = np.r_[ir, np.zeros(self.n - ir.size)]
            saida[c] = self.seco[c] + np.fft.irfft(np.fft.rfft(self.eco[c]) * np.fft.rfft(ir), self.n)
        return saida


def musica():
    rng = sorteio("música")
    r = Roda()
    solto = lambda ms: float(np.clip(rng.normal(0, ms), -2 * ms, 2 * ms)) / 1000

    # A viola: baixo no primeiro tempo e o acorde dedilhado em colcheias.
    desenho = [None, 1, 2, 3, 4, 3, 2, 1]
    for c, (baixo, notas) in enumerate(ACORDES):
        acorde = [hz(x) for x in notas.split()]
        meio = 8 <= c < 12
        r.poe(corda(rng, hz(baixo), 0.6, 3.6, 0.32), 4 * c, 0.62, 0.0, 0.1)
        r.poe(corda(rng, hz(baixo), 0.6, 2.4, 0.25), 4 * c + 2.5, 0.3, 0.0, 0.1, solto(6))
        for i, qual in enumerate(desenho):
            if qual is None:
                continue
            forca = (0.40 if i % 2 == 0 else 0.33) * (1.12 if meio else 1) * rng.uniform(0.88, 1.08)
            nota = abafar(viola(rng, acorde[qual], forca, 2.6, 0.6 + 0.1 * meio), (4 - i / 2) * BATIDA / SR)
            r.poe(nota, 4 * c + i / 2, 1, -0.38, 0.24, solto(5))

    # A marimba canta. No meio, a oitava de baixo acompanha.
    batida = 0.0
    for compasso, trecho in enumerate(MELODIA.replace("\n", " | ").strip(" |").split(" | ")):
        partes = trecho.split()
        for nota, vale in zip(partes[::2], map(float, partes[1::2])):
            if nota != "-":
                forte = batida % 4 == 0
                forca = (0.62 if forte else 0.52) * rng.uniform(0.92, 1.05)
                r.poe(barra(rng, hz(nota), forca, 1.7, 0.6 + 0.12 * forte), batida, 1, 0.2, 0.34, solto(4))
                if 8 <= compasso < 12:
                    r.poe(barra(rng, hz(nota) / 2, forca * 0.5, 1.6, 0.4), batida, 1, 0.34, 0.3, 0.006 + solto(4))
            batida += vale
    assert batida == 4 * COMPASSOS, batida

    # O tear, bem baixo: a lançadeira vai e volta nos tempos 2 e 4, o pente bate no 1 e no 3.
    for c in range(COMPASSOS):
        for tempo_, lado in ((1, -0.6), (3, 0.6)):
            r.poe(lancadeira(rng, 1, 0.24, 392 if lado < 0 else 440), 4 * c + tempo_, 0.2 * rng.uniform(0.85, 1.1), lado, 0.3, -0.19 + solto(5))
        for tempo_ in (0, 2):
            r.poe(madeira(rng, 196, 1, 0.12), 4 * c + tempo_, 0.17 * rng.uniform(0.85, 1.1), 0.05, 0.25, solto(4))
        for i in range(8):
            r.poe(pano(rng, 0.09, (2600, 4200), graos=1700, formato=(0.25, 0.75)), 4 * c + i / 2, (0.055 if i % 2 else 0.032) * rng.uniform(0.7, 1.1), 0.45, 0.2, solto(6))

    # O fundo de corda de arco, uma nota longa por voz.
    for c, (_, notas) in enumerate(ACORDES):
        vozes = notas.split()
        for i, lado in ((1, -0.7), (2, 0.7), (3, 0.0)):
            r.poe(sopro(hz(vozes[i]), 4 * BATIDA / SR + 1.0, 0.05, 1.0, 1.4, c + i), 4 * c, 1, lado, 0.5, -0.25)

    x = r.pronto()
    # Tudo aqui também é circular: o filtro e o limitador passam por três voltas e fica a do meio.
    giro = lambda f, y: f(np.concatenate([y, y, y], axis=1))[:, r.n : 2 * r.n]
    x = giro(lambda y: clarear(sosfilt(butter(2, 55, "high", fs=SR, output="sos"), y, axis=1), 6), x)
    for _ in range(4):
        x = x * db(-16.0 - integrado(x))
        x = giro(lambda y: segurar(y, db(-2.2)), x)
    return x


def integrado(x):
    """O volume da música inteira, com as portas da norma."""
    n, passo = int(0.4 * SR), int(0.1 * SR)
    z = np.stack([kfiltro(c) for c in np.atleast_2d(x)])
    soma = np.concatenate([np.zeros((z.shape[0], 1)), np.cumsum(z * z, axis=1)], axis=1)
    i = np.arange(0, z.shape[1] - n, passo)
    p = ((soma[:, i + n] - soma[:, i]) / n).sum(axis=0)
    p = p[p > 10 ** ((-70 + 0.691) / 10)]
    p = p[p > p.mean() / 10]
    return -0.691 + 10 * np.log10(p.mean())


# ---------------------------------------------------------------- arquivos

def gravar(caminho, x):
    x = np.atleast_2d(x)
    # Um grão de ruído menor que o último bit, para o som sumir liso. As pontas ficam em zero.
    ruido = sorteio(caminho.name)
    y = x * 32767 + (ruido.random(x.shape) - ruido.random(x.shape)) * (np.abs(x) > 0)
    with wave.open(str(caminho), "wb") as w:
        w.setnchannels(x.shape[0])
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(np.round(np.clip(y, -32768, 32767)).astype("<i2").T.tobytes())


def comprimir(wav, m4a, kbps):
    """
    AAC comum (LC), que o Safari, o Chrome e o Firefox entendem. O codificador `fast` do ffmpeg ficou mais perto do
    original que o de costume em todos os sons, comparando amostra por amostra. O `movie_timescale` guarda a duração em
    amostras, não em milésimos: sem ele o laço da música perde 10 amostras. Sem data nem nome de programa, para o arquivo
    não mudar à toa.
    """
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", wav, "-map_metadata", "-1", "-c:a", "aac", "-aac_coder", "fast", "-profile:a", "aac_low", "-b:a", f"{kbps}k",
         "-fflags", "+bitexact", "-flags:a", "+bitexact", "-movflags", "+faststart", "-movie_timescale", str(SR), "-threads", "1", m4a],
        check=True,
    )


def abrir(arquivo, canais=1):
    cru = subprocess.run(["ffmpeg", "-v", "error", "-i", arquivo, "-f", "f32le", "-ac", str(canais), "-ar", str(SR), "-"], check=True, capture_output=True).stdout
    return np.frombuffer(cru, "<f4").astype(float).reshape(-1, canais).T


def main():
    p = argparse.ArgumentParser(description="Gera os sons do Grão a Grão.")
    p.add_argument("--so", nargs="+", choices=[f.__name__ for f in EFEITOS], help="só estes efeitos")
    p.add_argument("--wav", type=Path, help="pasta para uma cópia sem perda dos efeitos")
    p.add_argument("--musica", type=Path, help="pasta para a música dos vídeos")
    a = p.parse_args()
    saida = RAIZ / "public" / "sons"
    saida.mkdir(parents=True, exist_ok=True)
    falhas = []
    print(f"{'som':<10}{'segundos':>9}{'LUFS':>8}{'pico':>7}{'KB':>7}")
    with tempfile.TemporaryDirectory() as tmp:
        for f, (dur, kbps) in EFEITOS.items():
            nome = f.__name__
            if a.so and nome not in a.so:
                continue
            m = Mesa(nome, dur)
            f(m)
            wav = Path(tmp) / f"{nome}.wav"
            m4a = saida / f"{nome}.m4a"
            folga = 0.3
            for _ in range(5):
                gravar(wav, m.pronto(folga))
                comprimir(wav, m4a, kbps)
                y = abrir(m4a)[0]
                pico = pico_real(y)
                if pico <= PICO:
                    break
                folga += pico - PICO + 0.1
            if a.wav:
                a.wav.mkdir(parents=True, exist_ok=True)
                (a.wav / wav.name).write_bytes(wav.read_bytes())
            volume, peso = lufs(y), m4a.stat().st_size
            print(f"{nome:<10}{y.size / SR:>9.3f}{volume:>8.1f}{pico:>7.1f}{peso / 1024:>7.1f}")
            if peso > MAX_BYTES or pico > PICO or abs(volume - ALVO) > 1:
                falhas.append(nome)
    if a.musica:
        a.musica.mkdir(parents=True, exist_ok=True)
        x = musica()
        wav = a.musica / "musica-tear.wav"
        gravar(wav, x)
        comprimir(wav, wav.with_suffix(".m4a"), 160)
        print(f"música: {x.shape[1] / SR:.3f} s, {integrado(x):.1f} LUFS, pico {pico_real(x):.1f} dBFS")
    if falhas:
        sys.exit("Fora da medida: " + ", ".join(falhas))


if __name__ == "__main__":
    main()
