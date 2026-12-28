"""Builds the two bus stops, and writes bus_stop.blend and bus_stop.glb next to this file.

    blender --background --factory-startup --python models/bus_stop/build_bus_stop.py

Points are given the way the game counts them: x to the right as seen from the road, y up, z towards the road, 0 on the paving. Buses drive
towards +x, so the pole stands at that end. Under each root (Flat, Curved) every part is its own mesh, and all but the glass and the lamps
share one picture. No company's name, logo or advert: the plate on the pole has a plain gold diamond.
"""
import math
import os

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
TEX, FINE = 1024, 2  # the picture is drawn FINE times larger and shrunk, for smooth edges
SWATCHES = {'body': 'E6E8EB', 'trim': '8A8F96', 'seat': 'B0B4B9', 'warning': 'FFC400', 'sign': '00D8E8', 'dark': '2A2F36', 'blue': '1C9AD6', 'green': '1F7A6B', 'under': 'D5D8DB', 'stone': 'A9A69D'}
# Where each drawing sits in the picture: left, top, width, height in pixels.
REGIONS = {'bollard': (0, 0, 320, 256), 'bus': (328, 0, 200, 240), 'diamond': (536, 0, 240, 180), 'route': (784, 0, 240, 240), 'board': (0, 264, 384, 320),
           'info': (392, 264, 144, 368), 'seat': (544, 264, 480, 96), 'roof': (544, 368, 480, 176), 'name': (0, 640, 1024, 112), 'paving': (0, 760, 1024, 200)}


def rgb(hexa): return np.array([int(hexa[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def linear(c): return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4


# ---- the picture ----
class Sheet:
    def __init__(self): self.px = np.full((TEX * FINE, TEX * FINE, 3), rgb('8A8F96'))

    def region(self, name):
        self.x, self.y, self.w, self.h = REGIONS[name]
        return self

    def poly(self, pts, hexa):
        """Fills a polygon given in pixels from the region's top left; the even-odd rule, cut off at the region's edge."""
        p = [((self.x + min(max(a, 0), self.w)) * FINE, (self.y + min(max(b, 0), self.h)) * FINE) for a, b in pts]
        x0, x1 = int(min(a for a, _ in p)), math.ceil(max(a for a, _ in p))
        y0, y1 = int(min(b for _, b in p)), math.ceil(max(b for _, b in p))
        if x1 <= x0 or y1 <= y0: return
        gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        inside = np.zeros(gx.shape, bool)
        for (ax, ay), (bx, by) in zip(p, p[1:] + p[:1]):
            if ay != by: inside ^= ((ay > gy) != (by > gy)) & (gx < (bx - ax) * (gy - ay) / (by - ay) + ax)
        self.px[y0:y1, x0:x1][inside] = rgb(hexa)

    def rect(self, x, y, w, h, hexa, r=0):
        if not r: return self.poly([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], hexa)
        arc = [(cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a))) for cx, cy, s in ((x + w - r, y + r, -90), (x + w - r, y + h - r, 0), (x + r, y + h - r, 90), (x + r, y + r, 180)) for a in range(s, s + 91, 15)]
        self.poly(arc, hexa)

    def text(self, words, x, y, tall, hexa, align='LEFT'):
        """Blender's own font, laid out as a flat mesh; y is the foot of the letters and tall the height of a capital."""
        c = bpy.data.curves.new('text', 'FONT')
        c.body, c.align_x, c.size = words, align, tall / .72
        o = bpy.data.objects.new('text', c)
        bpy.context.collection.objects.link(o)
        me = o.to_mesh()
        me.calc_loop_triangles()
        for t in me.loop_triangles: self.poly([(x + me.vertices[v].co.x, y - me.vertices[v].co.y) for v in t.vertices], hexa)
        bpy.data.objects.remove(o)

    def speckle(self, name, much, seed):
        x, y, w, h = (v * FINE for v in REGIONS[name])
        noise = np.random.default_rng(seed).integers(-2, 3, (h // FINE, w // FINE)).repeat(FINE, 0).repeat(FINE, 1)
        self.px[y:y + h, x:x + w] = np.clip(self.px[y:y + h, x:x + w] + noise[..., None] * much, 0, 1)


def draw():
    s = Sheet()
    # The bollard unrolled, a metre tall: a yellow band with a black chevron on each of its four sides, pointing the way the buses go.
    s.region('bollard').rect(0, 0, 320, 256, 'BDC1C5')
    s.rect(0, 0, 320, 14, 'A9A69D')
    top, tall = 26, 84
    s.rect(0, top, 320, tall, 'FFC400')
    for i in range(4):
        x = i * 80 + 9
        s.poly([(x, top), (x + 32, top), (x + 62, top + tall / 2), (x + 32, top + tall), (x, top + tall), (x + 30, top + tall / 2)], '1B1B1B')
    # The bus sign: the front of a bus in white on blue.
    s.region('bus').rect(0, 0, 200, 240, '1C9AD6')
    s.poly([(44, 60), (50, 36), (64, 26), (136, 26), (150, 36), (156, 60), (162, 184), (156, 192), (44, 192), (38, 184)], 'FFFFFF')
    for x in (48, 130): s.rect(x, 186, 22, 28, 'FFFFFF', 5)
    s.rect(72, 36, 56, 14, '1C9AD6', 5)
    s.poly([(58, 64), (142, 64), (147, 126), (53, 126)], '1C9AD6')
    for x in (52, 126): s.rect(x, 146, 22, 16, '1C9AD6', 6)
    # A plain gold diamond where the real plate has the public transport logo.
    s.region('diamond').rect(0, 0, 240, 180, '00D8E8')
    s.poly([(120, 22), (196, 90), (120, 158), (44, 90)], 'FFC400')
    # The stop's own plate: a heading, its name and the empty squares for service numbers.
    s.region('route').rect(0, 0, 240, 240, '12799A')
    s.rect(8, 8, 224, 56, '1C9AD6')
    s.text('BUS STOP', 120, 48, 25, 'FFFFFF', 'CENTER')
    s.rect(8, 64, 224, 30, 'FFFFFF')
    s.rect(44, 75, 152, 8, '8DA3AE')
    s.rect(8, 132, 224, 100, 'F4F6F7')
    for x in (82, 157): s.rect(x, 132, 2, 100, 'B8C2C8')
    s.rect(8, 181, 224, 2, 'B8C2C8')
    # The notice board: a frame, a turquoise heading, a street map and lines of small print.
    s.region('board').rect(0, 0, 384, 320, '8A8F96')
    s.rect(12, 12, 360, 296, 'F1F4F5')
    s.rect(12, 12, 360, 34, '1C8FA8')
    s.text('BUS SERVICES', 24, 37, 16, 'FFFFFF')
    s.rect(24, 58, 210, 150, 'DDEBE0')
    for a, b, c, d in ((24, 100, 234, 116), (24, 170, 234, 160), (80, 58, 96, 208), (170, 58, 150, 208)):
        flat = abs(c - a) > abs(d - b)
        s.poly([(a, b - 4), (c, d - 4), (c, d + 4), (a, b + 4)] if flat else [(a - 4, b), (a + 4, b), (c + 4, d), (c - 4, d)], 'FFFFFF')
    s.rect(116, 122, 14, 14, 'FFC400', 5)
    for i in range(9): s.rect(248, 60 + i * 17, 112 - (i * 37) % 40, 6, 'A9B4BB')
    for i in range(5):
        s.rect(24, 222 + i * 16, 336, 13, 'CFE6EE' if i % 2 else 'E3EDF1')
        for k in range(6): s.rect(32 + k * 55, 226 + i * 16, 30, 5, '8DA3AE')
    # The tall panel on the pole.
    s.region('info').rect(0, 0, 144, 368, '8A8F96')
    s.rect(14, 14, 116, 340, 'F7F9FA')
    s.rect(14, 14, 116, 26, '1C9AD6')
    for i in range(14): s.rect(26, 58 + i * 20, 92 - (i * 29) % 34, 6, 'C3CCD2')
    # Seat slats, the roof's panels, the name board and the paving with the yellow line.
    s.region('seat').rect(0, 0, 480, 96, 'B0B4B9')
    for i in range(1, 6): s.rect(0, i * 16 - 2, 480, 4, '959AA0')
    s.region('roof').rect(0, 0, 480, 176, 'E6E8EB')
    for i in range(1, 6): s.rect(i * 80 - 1, 0, 2, 176, 'BFC3C8')
    s.rect(0, 87, 480, 2, 'CBCFD3')
    s.region('name').rect(0, 0, 1024, 112, '1F7A6B')
    s.text('Bus Stop', 28, 78, 48, 'FFFFFF')
    s.text('B04', 996, 78, 48, 'FFFFFF', 'RIGHT')
    s.region('paving').rect(0, 0, 1024, 200, '74777A')
    s.speckle('paving', .012, 7)
    for i in range(1, 4): s.rect(i * 256 - 1, 0, 3, 200, '5E6164')
    for i, h in enumerate(SWATCHES.values()):
        s.x, s.y, s.w, s.h = i * 40, 968, 40, 56
        s.rect(0, 0, 40, 56, h)
    small = s.px.reshape(TEX, FINE, TEX, FINE, 3).mean((1, 3))
    img = bpy.data.images.new('bus_stop', TEX, TEX)
    img.pixels.foreach_set(np.dstack([small[::-1], np.ones((TEX, TEX))]).astype(np.float32).ravel())
    img.pack()
    return img


def swatch(name): return (20 + 40 * list(SWATCHES).index(name)) / TEX, 1 - 996 / TEX


def region(name, a=0, b=1, c=0, d=1):
    """The corners of a drawing, or a piece of it: a..b from the left, c..d from the foot."""
    x, y, w, h = REGIONS[name]
    u, v = lambda t: (x + 1 + (w - 2) * t) / TEX, lambda t: 1 - (y + h - 1 - (h - 2) * t) / TEX
    return [(u(a), v(c)), (u(b), v(c)), (u(b), v(d)), (u(a), v(d))]


# ---- the parts ----
class Part:
    def __init__(self, mat='Stop'): self.v, self.f, self.uv, self.mat = [], [], [], mat

    def face(self, pts, skin):
        """Corners anticlockwise as seen; skin is a colour's name or a corner of the picture for each point."""
        self.f.append(list(range(len(self.v), len(self.v) + len(pts))))
        self.v += [(x, -z, y) for x, y, z in pts]
        self.uv.append([swatch(skin)] * len(pts) if isinstance(skin, str) else skin)

    def box(self, x0, x1, y0, y1, z0, z1, skin, leave=(), **own):
        """leave names sides that nobody sees (left, right, foot, top, back, front); own gives a side its own skin."""
        for side, pts in {'front': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], 'back': [(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)],
                          'right': [(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)], 'left': [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)],
                          'top': [(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], 'foot': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)]}.items():
            if side not in leave: self.face(pts, own.get(side, skin))

    def tube(self, x, z, n, rings, skins, lid=None, tip=None):
        """Rings of (radius, height) from the foot up, a skin between each two; a flat lid, or one that rises to a tip at that height."""
        # Side 1 starts at the road, which puts the middle of a bollard's chevron there.
        at = lambda r, y, i: (x + r * math.sin(math.tau * (i - 1) / n), y, z + r * math.cos(math.tau * (i - 1) / n))
        for (r, y), (R, Y), skin in zip(rings, rings[1:], skins):
            for i in range(n):
                self.face([at(r, y, i), at(r, y, i + 1), at(R, Y, i + 1), at(R, Y, i)], skin if isinstance(skin, str) else region(skin[0], i / n, (i + 1) / n))
        if tip:
            for i in range(n): self.face([at(*rings[-1], i), at(*rings[-1], i + 1), (x, tip, z)], lid)
        elif lid: self.face([at(*rings[-1], i) for i in range(n)], lid)

    def beam(self, a, b, wide, tall, skin):
        """A beam from a to b, both at its top, with sides and an underside; wide and tall are given for each end."""
        dx, dz = b[0] - a[0], b[2] - a[2]
        l = math.hypot(dx, dz)
        p = lambda o, k, s, down: (o[0] - dz / l * wide[k] / 2 * s, o[1] - (tall[k] if down else 0), o[2] + dx / l * wide[k] / 2 * s)
        self.face([p(a, 0, 1, 1), p(b, 1, 1, 1), p(b, 1, 1, 0), p(a, 0, 1, 0)], skin)
        self.face([p(b, 1, -1, 1), p(a, 0, -1, 1), p(a, 0, -1, 0), p(b, 1, -1, 0)], skin)
        self.face([p(a, 0, -1, 1), p(b, 1, -1, 1), p(b, 1, 1, 1), p(a, 0, 1, 1)], skin)

    def count(self): return sum(len(f) - 2 for f in self.f)

    def build(self, name, mats):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.materials.append(mats[self.mat])
        layer = me.uv_layers.new(name='UVMap')
        for poly, uvs in zip(me.polygons, self.uv):
            for i, u in zip(poly.loop_indices, uvs): layer.data[i].uv = u
        me.validate(); me.update()
        o = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(o)
        return o


# ---- what both stops have ----
def pad(p, x0, x1):
    """Paving whose sides go on below the ground, so that it never floats on a slope, and the yellow line at the kerb."""
    back, line, kerb, edge = -1.55, 1.36, 1.51, 1.6
    p.box(x0, x1, -.4, 0, back, edge, 'trim', leave=('foot', 'top'))
    q = lambda z0, z1: [(x0, 0, z1), (x1, 0, z1), (x1, 0, z0), (x0, 0, z0)]
    p.face(q(back, line), region('paving')); p.face(q(line, kerb), 'warning'); p.face(q(kerb, edge), 'seat')


def bollard(p, x, z=1.12):
    p.tube(x, z, 8, [(.1, 0), (.1, .94), (.07, .985)], [('bollard',), 'stone'], 'stone', 1.005)


def bench(p, x, arms, long=1.4, z=-.3):
    x0, x1 = x - long / 2, x + long / 2
    p.box(x0, x1, .41, .46, z - .21, z + .21, 'seat', top=region('seat'))
    for a in (x0 + .22, x1 - .28): p.box(a, a + .06, 0, .41, z - .05, z + .05, 'trim', leave=('foot', 'top'))
    for a in ((x0 + .05, x - .025, x1 - .1) if arms else ()):  # a bent strap, seen from both sides
        bend = [(.46, z - .17), (.68, z - .13), (.68, z + .13), (.46, z + .17)]
        for (y, k), (Y, K) in zip(bend, bend[1:]):
            q = [(a, y, k), (a, Y, K), (a + .05, Y, K), (a + .05, y, k)]
            p.face(q, 'dark'); p.face(q[::-1], 'dark')


def pole(p, x, z=.84):
    """The signs face along the road, towards whoever comes; the tall panel faces the road."""
    p.box(x - .13, x + .13, 0, .03, z - .13, z + .13, 'trim', leave=('foot',))
    p.tube(x, z, 6, [(.045, .03), (.045, 2.62)], ['trim'])
    p.box(x - .02, x + .02, 2.62, 3.2, z - .24, z + .24, 'blue', left=region('bus'), right=region('bus'))
    p.box(x - .02, x + .02, 2.13, 2.58, z + .05, z + .65, 'sign', left=region('diamond'), right=region('diamond'))
    p.box(x - .02, x + .02, 1.98, 2.58, z - .65, z - .05, 'blue', left=region('route'), right=region('route'))
    p.box(x - .2, x + .2, .85, 1.85, z - .06, z + .09, 'trim', front=region('info'), back=region('info'))


def pane(glass, frame, x0, x1, z):
    glass.face([(x0, .2, z), (x1, .2, z), (x1, 2.0, z), (x0, 2.0, z)], 'dark')
    for y in (.16, 2.0): frame.box(x0, x1, y, y + .04, z - .02, z + .02, 'trim', leave=('left', 'right', 'foot'))


def notice(p, x, z, half=.57): p.box(x - half, x + half, 1.9 - half * 5 / 3, 1.9, z + .03, z + .08, 'trim', front=region('board'))


# ---- the two shelters ----
def parts(): return {'Body': Part(), 'Roof': Part(), 'Columns': Part(), 'Glass': Part('Glass'), 'Seats': Part(), 'Bollards': Part(), 'Signage': Part(), 'Lights': Part('Light')}


def flat():
    """The modern one: a flat roof rising towards the road, on square columns in one row at the back, with tapered arms."""
    s = parts()
    half, back, front, row = 3.8, -1.35, 1.45, -.85
    at = lambda x, z, down: (x, 2.5 + .35 * (z - back) / (front - back) - down, z)
    roof, deep, sunk, i = s['Roof'], .17, .06, .07
    ring = lambda k, down: [at(-half + k, front - k, down), at(half - k, front - k, down), at(half - k, back + k, down), at(-half + k, back + k, down)]
    top, low, lip, inner = ring(0, 0), ring(0, deep), ring(i, deep), ring(i, sunk)
    roof.face(top, region('roof'))
    for a in range(4):
        b = (a + 1) % 4
        roof.face([low[a], low[b], top[b], top[a]], 'body'); roof.face([lip[a], lip[b], low[b], low[a]], 'body'); roof.face([lip[b], lip[a], inner[a], inner[b]], 'trim')
    roof.face(inner[::-1], 'under')
    for z in (-.05, .75): roof.beam(at(-half + i, z, sunk), at(half - i, z, sunk), (.06, .06), (.09, .09), 'trim')
    for x in (-1.5, 1.5): roof.beam(at(x, back + i, sunk), at(x, front - i, sunk), (.06, .06), (.09, .09), 'trim')
    for x in (-3.0, 0, 3.0):
        c, w, knee = s['Columns'], .05, .40
        c.box(x - .07, x + .07, 0, at(0, row, knee)[1], row - .07, row + .07, 'trim', leave=('foot', 'top'))
        edge = [at(0, back + i, deep), at(0, row - .07, knee), at(0, row + .07, knee), at(0, front - i, deep), at(0, front - i, sunk), at(0, back + i, sunk)]  # seen from the left
        side = lambda k: [(x + k, y, z) for _, y, z in edge]
        c.face(side(-w), 'trim'); c.face(side(w)[::-1], 'trim')
        for a in (0, 2): c.face([side(-w)[a], side(w)[a], side(w)[a + 1], side(-w)[a + 1]], 'trim')
        s['Lights'].face([at(x + a, z, sunk + .1) for a, z in ((.12, .3), (.72, .3), (.72, .42), (.12, .42))] if x < 1 else [at(x + a, z, sunk + .1) for a, z in ((-.72, .3), (-.12, .3), (-.12, .42), (-.72, .42))], 'body')
    for x in (-1.5, 1.5): s['Columns'].box(x - .045, x + .045, 0, 2.08, row - .045, row + .045, 'trim', leave=('foot',))
    for a, b in ((-2.93, -1.545), (.07, 1.455), (1.545, 2.93)): pane(s['Glass'], s['Columns'], a, b, row)
    notice(s['Signage'], -2.24, row)
    bench(s['Seats'], .76, True, 1.35); bench(s['Seats'], 2.24, False, 1.35)
    for x in (-3.45, -1.15, 1.15, 3.45): bollard(s['Bollards'], x)
    pole(s['Signage'], 4.65)
    pad(s['Body'], -4.0, 4.9)
    return s


def curved():
    """The older one: a gently curved roof held at its edges by arms that spread from round columns, with a road-name board across its end."""
    s = parts()
    span, back, front, row = 3.0, -1.5, 1.45, -.7
    half = span + 1.2
    rise = lambda t: 2.36 + .44 * t + .17 * 4 * t * (1 - t)  # t from the back edge to the front
    n = 4
    t = [k / n for k in range(n + 1)]
    z = [back + (front - back) * k for k in t]
    beam = [.06 + .10 * math.sin(math.pi * k) for k in t]  # the end beams are deepest in the middle
    roof, thin, w = s['Roof'], .05, .09
    for k in range(n):
        y0, y1, z0, z1 = rise(t[k]), rise(t[k + 1]), z[k], z[k + 1]
        roof.face([(-half, y1, z1), (half, y1, z1), (half, y0, z0), (-half, y0, z0)], region('roof', c=1 - t[k + 1], d=1 - t[k]))
        roof.face([(-half, y0 - thin, z0), (half, y0 - thin, z0), (half, y1 - thin, z1), (-half, y1 - thin, z1)], 'under')
        for e in (-1, 1):
            out, inn, d0, d1 = e * half, e * (half - w), beam[k], beam[k + 1]
            turn = lambda q: q if e < 0 else q[::-1]
            roof.face(turn([(out, y0 - d0, z0), (out, y1 - d1, z1), (out, y1, z1), (out, y0, z0)]), 'body')
            roof.face(turn([(inn, y1 - d1, z1), (inn, y0 - d0, z0), (inn, y0 - thin, z0), (inn, y1 - thin, z1)]), 'trim')
            roof.face(turn([(inn, y0 - d0, z0), (inn, y1 - d1, z1), (out, y1 - d1, z1), (out, y0 - d0, z0)]), 'trim')
    yb, yf = rise(0), rise(1)
    roof.face([(-half, yf - thin, front), (half, yf - thin, front), (half, yf, front), (-half, yf, front)], 'body')
    roof.face([(half, yb - thin, back), (-half, yb - thin, back), (-half, yb, back), (half, yb, back)], 'body')
    for x in (-span, 0, span):
        s['Columns'].tube(x, row, 8, [(.1, 0), (.1, 2.12)], ['trim'], 'trim')
        for e in (-1, 1):
            for end, u in ((front - .1, .97), (back + .1, .03)):
                s['Columns'].beam((x + e * .03, 2.12, row + (.03 if end > row else -.03)), (max(-half + .05, min(half - .05, x + e * (span / 2 - .04))), rise(u) - thin, end), (.09, .05), (.36, .07), 'trim')
        s['Lights'].tube(x, row, 6, [(.075, 2.12), (.06, 2.28)], ['body'])
    for x in (-2.6, -1.5, -.4): s['Columns'].box(x - .035, x + .035, 0, 2.08, row - .035, row + .035, 'trim', leave=('foot',))
    for a, b in ((-2.565, -1.535), (-1.465, -.435)): pane(s['Glass'], s['Columns'], a, b, row)
    notice(s['Signage'], -2.05, row, .5)
    bench(s['Seats'], -1.5, True); bench(s['Seats'], 1.5, False)
    # The road-name board, read from both ends of the road.
    x, z0, z1 = -half + .12, -.85, 1.2
    low = lambda k: rise((k - back) / (front - back)) + .05
    a, b, tall = low(z0), low(z1), .24
    q = lambda k: [(k, a, z0), (k, b, z1), (k, b + tall, z1), (k, a + tall, z0)]
    L, R = q(x - .025), q(x + .025)
    g = s['Signage']
    g.face(L, region('name')); g.face([R[1], R[0], R[3], R[2]], region('name'))
    g.face([L[3], L[2], R[2], R[3]], 'body'); g.face([L[1], L[0], R[0], R[1]], 'trim')
    for k in (z0, z1): g.box(x - .04, x + .04, low(k) - .09, low(k) + tall + .03, k - .045, k + .045, 'body', leave=('foot',))
    # The bin, by the end where nobody boards.
    s['Body'].tube(-3.7, -.75, 8, [(.27, 0), (.27, .72), (.29, .74), (.2, .92)], ['seat', 'dark', 'dark'], 'dark')
    for x in (-3.75, -1.25, 1.25, 3.75): bollard(s['Bollards'], x)
    pole(s['Signage'], 5.05)
    pad(s['Body'], -4.4, 5.3)
    return s


def materials(img):
    out = {}
    for name, rough in (('Stop', .7), ('Glass', .15), ('Light', .5)):
        m = out[name] = bpy.data.materials.new(name)
        m.use_nodes = True
        p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        p.inputs['Roughness'].default_value = rough
        m.use_backface_culling = name != 'Glass'
        if name == 'Stop':
            t = m.node_tree.nodes.new('ShaderNodeTexImage')
            t.image = img
            m.node_tree.links.new(t.outputs['Color'], p.inputs['Base Color'])
        elif name == 'Glass':
            p.inputs['Base Color'].default_value = [linear(c) for c in rgb('2A2F36')] + [1]
            p.inputs['Alpha'].default_value = .45
            m.surface_render_method = 'BLENDED'
        else:
            p.inputs['Base Color'].default_value = p.inputs['Emission Color'].default_value = (1, .93, .8, 1)
            p.inputs['Emission Strength'].default_value = 1
    return out


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = materials(draw())
    for name, make in (('Flat', flat), ('Curved', curved)):
        root = bpy.data.objects.new(name, None)
        bpy.context.collection.objects.link(root)
        made, total = make(), 0
        for part, p in made.items():
            p.build(f'{name}_{part}', mats).parent = root
            total += p.count()
        size = [max(v[k] for p in made.values() for v in p.v) - min(v[k] for p in made.values() for v in p.v) for k in range(3)]
        print(name, 'triangles', total, {k: p.count() for k, p in made.items()}, 'x, z, y size', [round(v, 2) for v in size])
    bpy.context.preferences.filepaths.save_version = 0  # no .blend1 backup next to it
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'bus_stop.blend'), compress=True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, 'bus_stop.glb'), export_format='GLB', export_yup=True)
    print('glb bytes', os.path.getsize(os.path.join(HERE, 'bus_stop.glb')))


main()
