"""Builds the two bus stops and the arrival display that some have, and writes bus_stop.blend and bus_stop.glb next to this file.

    blender --background --factory-startup --python models/bus_stop/build_bus_stop.py

Points are given the way the game counts them: x to the right as seen from the road, y up, z towards the road, 0 on the paving. Buses drive
towards +x, so the pole stands at that end. Under each root (Flat, Curved) every part is its own mesh, and all but the glass and the lamps
share one picture. Boards are the faces with the stop's own words, apart so that the game can lay a real stop's over them. No company's name, logo or advert: the plate on the pole has a plain gold diamond.
"""
import math
import os

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
TEX, FINE = 1024, 2  # the picture is drawn FINE times larger and shrunk, for smooth edges
SWATCHES = {'body': 'E6E8EB', 'trim': '8A8F96', 'seat': 'B0B4B9', 'warning': 'FFC400', 'sign': '00D8E8', 'dark': '2A2F36', 'blue': '1C9AD6', 'green': '1F7A6B', 'under': 'D5D8DB', 'stone': 'A9A69D', 'far': '6E757C', 'paving': '74777A'}
# Where each drawing sits in the picture: left, top, width, height in pixels.
REGIONS = {'bollard': (0, 0, 320, 256), 'bus': (328, 0, 200, 240), 'diamond': (536, 0, 240, 180), 'route': (784, 0, 240, 240), 'board': (0, 264, 384, 320),
           'info': (392, 264, 144, 368), 'seat': (544, 264, 480, 96), 'roof': (544, 368, 480, 176), 'name': (0, 640, 776, 92), 'paving': (0, 760, 776, 200), 'screen': (784, 552, 240, 408)}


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
    # The board of bus services: a dark heading, a block for each service with its stops in columns, a list at the side and a coloured strip at the foot.
    green = '86D64B'
    s.region('board').rect(0, 0, 384, 320, '5E6469')
    s.rect(10, 10, 364, 300, 'F1F4F5')
    s.rect(10, 10, 364, 30, '1D3B45')
    s.text('Bus Stop', 20, 32, 15, 'FFFFFF')
    s.text('BUS SERVICES', 364, 31, 12, 'A9D7D2', 'RIGHT')
    for i, no in enumerate(('7', '14', '28', '66', '105', '153')):
        x, y = 18 + i % 2 * 139, 48 + i // 2 * 72
        s.rect(x, y, 132, 66, 'FFFFFF')
        s.rect(x, y, 40, 16, green)
        s.text(no, x + 20, y + 13, 10, '14202A', 'CENTER')
        s.rect(x + 44, y + 5, 60, 6, '3D4C55')
        for c in range(3):
            s.rect(x + 3 + c * 44, y + 20, 2, 44, ('E0A21B', '3A8FC4', 'C9508E')[(i + c) % 3])
            for k in range(6 if c < 2 else 4 - i % 3): s.rect(x + 8 + c * 44, y + 21 + k * 7.4, 32 - (i * 7 + k * 11 + c * 5) % 14, 3, '8C989F')
    for i in range(14):
        s.rect(300, 48 + i * 15, 24, 12, green)
        s.rect(328, 51 + i * 15, 38 - (i * 13) % 16, 5, '8C989F')
    for i, h in enumerate(('F2C230', green, '3AA6B9')):
        s.rect(18, 266 + i * 13, 348, 11, h)
        for k in range(24): s.rect(24 + k * 14.2, 269 + i * 13, 8, 5, 'F6F8F8')
    # The tall panel on the pole: a pale sheet of timetables in a grey frame.
    s.region('info').rect(0, 0, 144, 368, '8A8F96')
    s.rect(12, 12, 120, 344, 'E9F1EC')
    for i, y in enumerate((22, 132, 242)):
        s.rect(20, y, 34, 13, green)
        s.rect(60, y + 4, 56 - i * 9, 5, '3D4C55')
        for k in range(10): s.rect(20, y + 21 + k * 8, 104 - (i * 17 + k * 23) % 38, 3, 'A3B1AC')
    # The arrival display: the stop, what is just coming, then each service with its minutes and where it goes.
    s.region('screen').rect(0, 0, 240, 408, '2B2F31')
    s.rect(8, 8, 172, 24, '8FCBBB', 4)
    s.rect(8, 8, 50, 24, '14949B', 4)
    s.text('04', 33, 25, 11, 'FFFFFF', 'CENTER')
    s.text('BUS STOP', 64, 25, 11, '12383C')
    s.text('17:32', 232, 26, 13, 'FFFFFF', 'RIGHT')
    s.rect(8, 40, 100, 15, 'EDEFEF', 3)
    s.text('INCOMING BUSES', 13, 51, 7.5, '23282A')
    s.rect(8, 53, 224, 52, 'C9CFCF', 4)
    s.rect(9.5, 54.5, 221, 49, '2B2F31', 3)
    for i, no in enumerate(('7', '28', '66', '153')):
        x = 16 + i * 53
        s.text('Arr', x + 24, 72, 9, 'FFFFFF', 'CENTER')
        s.poly([(x, 89), (x + 6, 78), (x + 47, 78), (x + 47, 100), (x + 6, 100)], green)
        s.text(no, x + 27, 94, 10, '14202A', 'CENTER')
    for t, x in (('SERVICE', 10), ('ARR (min)', 72), ('NEXT', 122), ('DESTINATION', 166)): s.text(t, x, 119, 6, 'C9CFCF')
    for i, (no, a, b) in enumerate((('7', 'Arr', '9'), ('14', '4', '15'), ('28', 'Arr', '11'), ('66', 'Arr', '8'), ('105', '7', '19'), ('153', 'Arr', '12'), ('170', '12', '24'))):
        y = 124 + i * 38
        s.rect(8, y, 224, 35, '565B5D' if i % 2 else '3E4345', 3)
        s.rect(8, y, 56, 35, green, 3)
        s.text(no, 36, y + 24, 14, '14202A', 'CENTER')
        s.text(a, 72, y + 24, 14 if a != 'Arr' else 12, 'FFFFFF')
        s.text(b, 122, y + 24, 14, 'FFFFFF')
        s.rect(166, y + 9, 56 - i * 11 % 20, 5, 'FFFFFF')
        s.rect(166, y + 21, 44 - i * 7 % 18, 4, 'AEB6B6')
    for i, h in enumerate(('56C486', 'F2C230', 'E2574C')):
        s.rect(20 + i * 74, 394, 4, 10, h)
        s.rect(28 + i * 74, 397, 40, 4, 'AEB6B6')
    # Seat slats, the roof's panels, the name board and the paving with the yellow line.
    s.region('seat').rect(0, 0, 480, 96, 'B0B4B9')
    for i in range(1, 6): s.rect(0, i * 16 - 2, 480, 4, '959AA0')
    s.region('roof').rect(0, 0, 480, 176, 'E6E8EB')
    for i in range(1, 6): s.rect(i * 80 - 1, 0, 2, 176, 'BFC3C8')
    s.rect(0, 87, 480, 2, 'CBCFD3')
    s.region('name').rect(0, 0, 776, 92, '1F7A6B')
    s.text('Bus Stop', 24, 64, 38, 'FFFFFF')
    s.text('B04', 752, 64, 38, 'FFFFFF', 'RIGHT')
    s.region('paving').rect(0, 0, 776, 200, '74777A')
    s.speckle('paving', .012, 7)
    for i in range(1, 4): s.rect(i * 194 - 1, 0, 2, 200, '5E6164')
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
def pad(p, x0, x1, back=-1.55):
    """Paving whose sides go on below the ground, so that it never floats on a slope, and the yellow line at the kerb."""
    line, kerb, edge = 1.36, 1.51, 1.6
    p.box(x0, x1, -1.6, 0, back, edge, 'trim', leave=('foot', 'top'))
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


def pole(p, words, x, z=.84):
    """The signs and the tall panel under them all face along the road, towards whoever comes."""
    p.box(x - .13, x + .13, 0, .03, z - .13, z + .13, 'trim', leave=('foot',))
    p.tube(x, z, 6, [(.045, .03), (.045, 2.62)], ['trim'])
    p.box(x - .02, x + .02, 2.62, 3.2, z - .24, z + .24, 'blue', left=region('bus'), right=region('bus'))
    p.box(x - .02, x + .02, 2.13, 2.58, z + .05, z + .65, 'sign', left=region('diamond'), right=region('diamond'))
    p.box(x - .02, x + .02, 1.98, 2.58, z - .65, z - .05, 'blue', leave=('left', 'right'))
    sides(words, x - .02, x + .02, 1.98, 2.58, z - .65, z - .05, 'route')
    w, d, y = .21, .07, 1.82  # the panel round the pole, and its cap: a little wider, sloping to a flat top
    p.box(x - d, x + d, .62, y, z - w, z + w, 'trim', leave=('top',), left=region('info'), right=region('info'))
    q = lambda k, h: [(x - d - k, h, z + w + k), (x + d + k, h, z + w + k), (x + d + k, h, z - w - k), (x - d - k, h, z - w - k)]
    a, b = q(.02, y), q(-.035, y + .06)
    for i in range(4): p.face([a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]], 'seat')
    p.face(b, 'seat')


def sides(p, x0, x1, y0, y1, z0, z1, drawing):
    """The same drawing on the left and the right of a plate."""
    p.box(x0, x1, y0, y1, z0, z1, 'trim', leave=('front', 'back', 'top', 'foot'), left=region(drawing), right=region(drawing))


def pane(glass, frame, x0, x1, z):
    glass.face([(x0, .2, z), (x1, .2, z), (x1, 2.0, z), (x0, 2.0, z)], 'dark')
    for y in (.16, 2.0): frame.box(x0, x1, y, y + .04, z - .02, z + .02, 'trim', leave=('left', 'right', 'foot'))


def notice(p, words, x, z, half=.57):
    box = (x - half, x + half, 1.9 - half * 5 / 3, 1.9, z + .03, z + .08)
    p.box(*box, 'trim', leave=('front',))
    words.box(*box, 'trim', leave=('back', 'left', 'right', 'top', 'foot'), front=region('board'))


# ---- the two shelters ----
def parts(): return {'Body': Part(), 'Roof': Part(), 'Columns': Part(), 'Glass': Part('Glass'), 'Seats': Part(), 'Bollards': Part(), 'Signage': Part(), 'Boards': Part(), 'Lights': Part('Light')}


def flat(short=False):
    """The modern one, or a single bay of it for where the road has no more room: a flat roof rising towards the road, on square columns in one row at the back, with tapered arms."""
    s = parts()
    half, back, front, row = 2.05 if short else 3.8, -1.35, 1.45, -.85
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
    for x in ((0,) if short else (-1.5, 1.5)): roof.beam(at(x, back + i, sunk), at(x, front - i, sunk), (.06, .06), (.09, .09), 'trim')
    for x in ((-1.5, 1.5) if short else (-3.0, 0, 3.0)):
        c, w, knee = s['Columns'], .05, .40
        c.box(x - .07, x + .07, 0, at(0, row, knee)[1], row - .07, row + .07, 'trim', leave=('foot', 'top'))
        edge = [at(0, back + i, deep), at(0, row - .07, knee), at(0, row + .07, knee), at(0, front - i, deep), at(0, front - i, sunk), at(0, back + i, sunk)]  # seen from the left
        side = lambda k: [(x + k, y, z) for _, y, z in edge]
        c.face(side(-w), 'trim'); c.face(side(w)[::-1], 'trim')
        for a in (0, 2): c.face([side(-w)[a], side(w)[a], side(w)[a + 1], side(-w)[a + 1]], 'trim')
        s['Lights'].face([at(x + a, z, sunk + .1) for a, z in ((.12, .3), (.72, .3), (.72, .42), (.12, .42))] if x < 1 else [at(x + a, z, sunk + .1) for a, z in ((-.72, .3), (-.12, .3), (-.12, .42), (-.72, .42))], 'body')
    if short:
        s['Columns'].box(-.045, .045, 0, 2.08, row - .045, row + .045, 'trim', leave=('foot',))
        for a, b in ((-1.43, -.045), (.045, 1.43)): pane(s['Glass'], s['Columns'], a, b, row)
        notice(s['Signage'], s['Boards'], -.74, row)
        bench(s['Seats'], .74, True, 1.35)
        for x in (-1.75, 0, 1.75): bollard(s['Bollards'], x)
        pole(s['Signage'], s['Boards'], 2.85)
        pad(s['Body'], -2.2, 3.1)
        return s
    for x in (-1.5, 1.5): s['Columns'].box(x - .045, x + .045, 0, 2.08, row - .045, row + .045, 'trim', leave=('foot',))
    for a, b in ((-2.93, -1.545), (.07, 1.455), (1.545, 2.93)): pane(s['Glass'], s['Columns'], a, b, row)
    notice(s['Signage'], s['Boards'], -2.24, row)
    bench(s['Seats'], .76, True, 1.35); bench(s['Seats'], 2.24, False, 1.35)
    for x in (-3.45, -1.15, 1.15, 3.45): bollard(s['Bollards'], x)
    pole(s['Signage'], s['Boards'], 4.65)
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
    notice(s['Signage'], s['Boards'], -2.05, row, .5)
    bench(s['Seats'], -1.5, True); bench(s['Seats'], 1.5, False)
    # The road-name board, read from both ends of the road.
    x, z0, z1 = -half + .12, -.85, 1.2
    low = lambda k: rise((k - back) / (front - back)) + .05
    a, b, tall = low(z0), low(z1), .24
    q = lambda k: [(k, a, z0), (k, b, z1), (k, b + tall, z1), (k, a + tall, z0)]
    L, R = q(x - .025), q(x + .025)
    g = s['Signage']
    for side in (L, [R[1], R[0], R[3], R[2]]): s['Boards'].face(side, region('name'))
    g.face([L[3], L[2], R[2], R[3]], 'body'); g.face([L[1], L[0], R[0], R[1]], 'trim')
    for k in (z0, z1): g.box(x - .04, x + .04, low(k) - .09, low(k) + tall + .03, k - .045, k + .045, 'body', leave=('foot',))
    # The bin, by the end where nobody boards.
    s['Body'].tube(-3.7, -.75, 8, [(.27, 0), (.27, .72), (.29, .74), (.2, .92)], ['seat', 'dark', 'dark'], 'dark')
    for x in (-3.75, -1.25, 1.25, 3.75): bollard(s['Bollards'], x)
    pole(s['Signage'], s['Boards'], 5.05)
    pad(s['Body'], -4.4, 5.3)
    return s


def post():
    """Only the pole, for where not even one bay fits."""
    s = parts()
    pole(s['Signage'], s['Boards'], 0)
    pad(s['Body'], -.6, .6, .1)
    return s


def far(kind):
    """What is seen of a stop from a distance: its roof, columns, glass and signs as plain boxes."""
    p, x = Part(), {'Flat': 4.65, 'Curved': 5.05, 'Short': 2.85, 'Post': 0}[kind]
    if kind != 'Post':
        half, cols, panes = {'Flat': (3.8, (-3, 0, 3), ((-3, -1.5), (0, 3))), 'Curved': (4.2, (-3, 0, 3), ((-2.6, -.4),)), 'Short': (2.05, (-1.5, 1.5), ((-1.5, 1.5),))}[kind]
        lo, hi = 2.42, 2.78
        at = lambda y0, y1: [(-half, y1, 1.45), (half, y1, 1.45), (half, y0, -1.4), (-half, y0, -1.4)]
        top, low = at(lo, hi), at(lo - .1, hi - .1)
        p.face(top, 'body'); p.face(low[::-1], 'trim')
        for i in range(4): p.face([low[i], low[(i + 1) % 4], top[(i + 1) % 4], top[i]], 'body')
        for c in cols: p.box(c - .08, c + .08, 0, 2.4, -.9, -.74, 'trim', leave=('foot', 'top'))
        for a, b in panes:
            for q in ([(a, .2, -.8), (b, .2, -.8), (b, 2, -.8), (a, 2, -.8)], [(b, .2, -.84), (a, .2, -.84), (a, 2, -.84), (b, 2, -.84)]): p.face(q, 'far')
        p.face([(cols[0] - 1, 0, 1.6), (x + .25, 0, 1.6), (x + .25, 0, -1.55), (cols[0] - 1, 0, -1.55)], 'paving')
    p.box(x - .05, x + .05, 0, 2.62, .79, .89, 'trim', leave=('foot', 'top'))
    p.box(x - .03, x + .03, 2.6, 3.2, .6, 1.08, 'blue', leave=('foot',))
    p.box(x - .03, x + .03, 2.1, 2.58, .19, 1.49, 'sign', leave=('foot',))
    p.box(x - .07, x + .07, .62, 1.85, .63, 1.05, 'seat', leave=('foot',))
    return {'Far': p}


def display():
    """The arrival display: a dark unit on its own feet with a rounded top. Its middle is 0; the game puts it in the gap a shelter leaves for it."""
    s = {'Body': Part(), 'Screen': Part()}
    p, w, d = s['Body'], .43, .13
    p.box(-w, w, 0, 2.08, -d, d, 'trim', leave=('foot', 'top'), front='dark')
    p.face([(-w, 0, d + .004), (w, 0, d + .004), (w, .78, d + .004), (-w, .78, d + .004)], 'trim')
    arc = [(d, 2.08), (d * .7, 2.17), (-d * .2, 2.21), (-d, 2.2)]
    for (z, y), (Z, Y) in zip(arc, arc[1:]): p.face([(-w, y, z), (w, y, z), (w, Y, Z), (-w, Y, Z)], 'trim')
    p.face([(w, 2.08, -d), (-w, 2.08, -d), (-w, 2.2, -d), (w, 2.2, -d)], 'trim')
    for e in (-1, 1): p.face([(e * w, y, z) for z, y in (arc + [(-d, 2.08)])[::e]], 'trim')
    s['Screen'].face([(-.33, .88, d + .006), (.33, .88, d + .006), (.33, 2.0, d + .006), (-.33, 2.0, d + .006)], region('screen'))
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
    for name, make in (('Flat', flat), ('Curved', curved), ('Short', lambda: flat(True)), ('Post', post), ('Display', display), *((f'{k}_Away', lambda k=k: far(k)) for k in ('Flat', 'Curved', 'Short', 'Post'))):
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
