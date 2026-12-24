"""Mymensingh Zilla School campus, built from the real photos. Units: metres, X right, Y into the school, Z up.
Gate arch at the origin. Produces lists of polygons per material."""
import math
from collections import defaultdict
from mathutils import Vector as V
from mathutils.geometry import tessellate_polygon

F = defaultdict(list)          # material -> [ (points, uvs or None) ]
GROUP = 'static'

def face(mat, pts, uv=None): F[mat].append(([V(p) for p in pts], uv))

def box(mat, x0, x1, y0, y1, z0, z1, skip='', top=None, bottom=None):
    p = lambda x, y, z: (x, y, z)
    if '-x' not in skip: face(mat, [p(x0,y1,z0), p(x0,y0,z0), p(x0,y0,z1), p(x0,y1,z1)])
    if '+x' not in skip: face(mat, [p(x1,y0,z0), p(x1,y1,z0), p(x1,y1,z1), p(x1,y0,z1)])
    if '-y' not in skip: face(mat, [p(x0,y0,z0), p(x1,y0,z0), p(x1,y0,z1), p(x0,y0,z1)])
    if '+y' not in skip: face(mat, [p(x1,y1,z0), p(x0,y1,z0), p(x0,y1,z1), p(x1,y1,z1)])
    if '+z' not in skip: face(top or mat, [p(x0,y0,z1), p(x1,y0,z1), p(x1,y1,z1), p(x0,y1,z1)])
    if '-z' not in skip: face(bottom or mat, [p(x0,y1,z0), p(x1,y1,z0), p(x1,y0,z0), p(x0,y0,z0)])

def prism(poly, place, d, front, back=None, side=None, side_of=None, caps='fb'):
    """extrude a 2D outline (counter-clockwise seen from the front). place(u,v,w)->xyz, w 0 front .. d back"""
    n = len(poly)
    tris = tessellate_polygon([[V((u, v, 0)) for u, v in poly]])
    for a, b, c in tris:
        pa, pb, pc = poly[a], poly[b], poly[c]
        cr = (pb[0]-pa[0])*(pc[1]-pa[1]) - (pb[1]-pa[1])*(pc[0]-pa[0])
        if abs(cr) < 1e-9: continue
        t = (a, b, c) if cr > 0 else (a, c, b)
        if 'f' in caps: face(front, [place(*poly[i], 0) for i in t])
        if 'b' in caps: face(back or front, [place(*poly[i], d) for i in reversed(t)])
    for i in range(n):
        m = side_of(i, poly[i], poly[(i+1) % n]) if side_of else (side or front)
        if m is None: continue
        a, b = poly[i], poly[(i+1) % n]
        face(m, [place(*a, d), place(*b, d), place(*b, 0), place(*a, 0)])

def arch_notch(cx, hw, imp, rise, z0=0, seg=28):
    """points going right->left?  returned left foot -> over the arch -> right foot"""
    pts = [(cx-hw, z0)]
    for i in range(seg+1):
        a = math.pi - math.pi*i/seg
        pts.append((cx+hw*math.cos(a), imp+rise*math.sin(a)))
    pts.append((cx+hw, z0)); return pts

def wall_arches(u0, u1, z0, z1, arches, place, d, front, back, reveal, top=None):
    """wall u0..u1 with arched openings standing on z0"""
    poly = [(u0, z0)]
    marks = set()
    for (cx, hw, imp, rise) in sorted(arches):
        s = len(poly); poly += arch_notch(cx, hw, imp, rise, z0); marks |= set(range(s, len(poly)-1))
    poly += [(u1, z0), (u1, z1), (u0, z1)]
    def so(i, a, b):
        if i in marks: return reveal
        if a[1] == z0 and b[1] == z0: return None
        if a[1] == z1 and b[1] == z1: return top or front
        return front
    prism(poly, place, d, front, back, side_of=so)

def arch_band(cx, hw, imp, rise, w, place, d, mat, seg=28):
    """archivolt: a flat ring that follows the arch"""
    o = [(cx+(hw+w)*math.cos(math.pi*i/seg), imp+(rise+w)*math.sin(math.pi*i/seg)) for i in range(seg+1)]
    n = [(cx+hw*math.cos(math.pi*i/seg), imp+rise*math.sin(math.pi*i/seg)) for i in range(seg+1)]
    for i in range(seg):
        prism([n[i], o[i], o[i+1], n[i+1]], place, d, mat, caps='f')

def tube(mat, a, b, r, seg=8, cap=True):
    a, b = V(a), V(b); d = (b-a).normalized(); s = d.cross(V((0,0,1)) if abs(d.z) < .9 else V((1,0,0))).normalized(); t = d.cross(s)
    ring = lambda c: [c + (s*math.cos(2*math.pi*i/seg) + t*math.sin(2*math.pi*i/seg))*r for i in range(seg)]
    A, B = ring(a), ring(b)
    for i in range(seg):
        j = (i+1) % seg; face(mat, [A[i], B[i], B[j], A[j]][::-1])
    if cap: face(mat, list(reversed(B))[::-1]); face(mat, list(reversed(A)))

# ------------------------------------------------------------------ GATE
def gate():
    yf, d = -.5, 1.0
    pl = lambda u, v, w: (u, yf+w, v)
    HW, IMP, RISE, TOP = 2.0, 3.3, 1.62, 5.02
    wall_arches(-2.88, 2.88, 0, TOP, [(0, HW, IMP, RISE)], pl, d, 'brick', 'brick', 'white')
    for s in (-1, 1):                                         # plinth, impost band
        x0, x1 = sorted((s*2.0, s*2.96)); xi = 1.94*s
        a, b = sorted((xi, s*2.98))
        box('conc', a, b, yf-.10, yf+d+.10, 0, .52, skip='-z')
        box('conc', a, b, yf-.07, yf+d+.07, 3.2, 3.38)
        box('conc', a+.02, b-.02, yf-.035, yf+d+.035, 3.12, 3.2)
    for yy, nm in ((yf, -1), (yf+d, 1)):                       # yellow strip + tiled name board, both sides
        y0, y1 = sorted((yy, yy+nm*.03)); box('yellow', -2.9, 2.9, y0, y1, 4.94, 5.03)
    box('tile', -2.86, 2.86, yf+.0, yf+d, 5.02, 5.70, skip='-y+y-z+z')
    face('board', [(-2.9,yf-.03,5.03),(2.9,yf-.03,5.03),(2.9,yf-.03,5.70),(-2.9,yf-.03,5.70)], [(0,0),(1,0),(1,1),(0,1)])
    face('tile', [(2.9,yf+d+.03,5.03),(-2.9,yf+d+.03,5.03),(-2.9,yf+d+.03,5.70),(2.9,yf+d+.03,5.70)])
    for s in (-1, 1):
        x = 2.9*s; q = [(x,yf-.03,5.03),(x,yf+d+.03,5.03),(x,yf+d+.03,5.70),(x,yf-.03,5.70)]
        face('tile', q if s > 0 else q[::-1])
    for i, (z0, z1, o) in enumerate([(5.70,5.80,.04),(5.80,5.90,.09),(5.90,6.05,.16)]):   # stepped cornice
        box('redp', -2.9-o, 2.9+o, yf-.03-o, yf+d+.03+o, z0, z1, top='concd')
    # flood light + its stand, wire posts on the roof
    box('dark', -.14, .14, -.42, -.2, 6.18, 6.34); tube('dark', (0,-.3,6.05), (0,-.3,6.2), .02, 6)
    for x in (-1.75, 1.6):
        tube('dark', (x,0,6.05), (x,0,6.55), .022, 6)
        tube('dark', (x,0,6.55), (x-.32,0,6.95), .016, 6); tube('dark', (x,0,6.55), (x+.32,0,6.95), .016, 6)
    # hinge posts on the inner jambs
    for s in (-1, 1): box('steel', *sorted((s*1.90, s*1.965)), .02, .10, 0, 2.45)
    box('steel', -1.93, 1.93, .02, .10, .0, .018, skip='-z')   # track on the ground

def flank(pts, side):
    """curved boundary wall made of straight pieces with posts"""
    T, H = .13, 2.28
    for k in range(len(pts)-1):
        a, b = V((*pts[k], 0)), V((*pts[k+1], 0)); d = (b-a); L = d.length; d.normalize(); n = V((d.y, -d.x, 0))   # n points to the viewer (outside)
        if n.y > 0: n = -n
        def pl(z0, z1, o, mat, top=None):
            p = [a+n*(T+o), b+n*(T+o), b-n*(T+o), a-n*(T+o)]
            up = lambda q, z: q + V((0,0,z))
            for i, j in ((0,1),(2,3)):
                q = [up(p[i],z0), up(p[j],z0), up(p[j],z1), up(p[i],z1)]
                nn = (q[1]-q[0]).cross(q[2]-q[0]); want = n if i == 0 else -n
                face(mat, q if nn.dot(want) > 0 else q[::-1])
            q = [up(x, z1) for x in p]; nn = (q[1]-q[0]).cross(q[2]-q[0]); face(top or mat, q if nn.z > 0 else q[::-1])
            if o > 0 and z0 > .1: q = [up(x, z0) for x in p]; nn = (q[1]-q[0]).cross(q[2]-q[0]); face(mat, q if nn.z < 0 else q[::-1])
        pl(0, .55, .05, 'redp'); pl(.55, 2.1, 0, 'greyp'); pl(2.1, H, .05, 'redp', 'concd')

def post(x, y, h=2.95, w=.24):
    box('redp', x-w, x+w, y-w, y+w, 0, h, skip='-z+z'); 
    box('white', x-w-.004, x+w+.004, y-w+.05, y+w-.05, 2.3, h-.02, skip='-z+z-y+y')
    o = w+.07; box('redp', x-o, x+o, y-o, y+o, h, h+.07)
    t = (x, y, h+.24); c = [(x-o,y-o,h+.07),(x+o,y-o,h+.07),(x+o,y+o,h+.07),(x-o,y+o,h+.07)]
    for i in range(4): face('redp', [c[i], c[(i+1)%4], t])

def flanks():
    for s in (-1, 1):
        P = [(s*3.0, .0), (s*3.6, -.12), (s*4.3, -.38), (s*5.0, -.75), (s*5.8, -1.25), (s*7.6, -2.2), (s*10.5, -2.75), (s*14.5, -2.9), (s*19, -2.9), (s*24, -2.9)]
        flank(P, s)
        for q in (P[0], P[4], P[6], P[7], P[8], P[9]): post(q[0]+(.18*s if q is P[0] else 0), q[1])
    # small guard room on the right, yellowish, dark slab
    box('yellowp', 4.3, 10.6, 1.6, 6.2, 0, 3.1, skip='-z+z'); box('concd', 3.9, 11.0, 1.2, 6.6, 3.1, 3.32)
    box('green', 4.28, 4.31, 3.2, 4.2, .1, 2.2); box('dark', 6.6, 7.9, 1.585, 1.61, 1.3, 2.3)

# ------------------------------------------------------------------ MAIN BUILDING
PX = -4.0
def grille(x, y0, y1, z0, z1):
    w, h = y1-y0, z1-z0
    face('grille', [(x,y0,z0),(x,y1,z0),(x,y1,z1),(x,y0,z1)], [(0,0),(w/.1,0),(w/.1,h/.1),(0,h/.1)])
    for yy in (y0+.02, (y0+y1)/2, y1-.02): box('steelg', x-.015, x+.015, yy-.02, yy+.02, z0, z1, skip='-z+z')
    for zz in (z0+.02, z1-.02): box('steelg', x-.012, x+.012, y0, y1, zz-.02, zz+.02, skip='-y+y')

def door_arch(x, cy, hw=.62, imp=1.75, rise=.62, z0=.35, nx=1):
    """green wooden double door with a fan light, lying on a wall that faces +x"""
    pl = lambda u, v, w: (x+.05-w, cy+u, v)
    prism(arch_notch(0, hw+.1, z0+imp, rise+.1, z0), pl, .05, 'white')
    pl2 = lambda u, v, w: (x+.075-w, cy+u, v)
    prism(arch_notch(0, hw, z0+imp, rise, z0), pl2, .025, 'green')
    for s in (-1, 1):
        for k in range(9): z = z0+.18+k*.17; box('green', x+.07, x+.09, *sorted((cy+s*.06, cy+s*(hw-.05))), z, z+.12)
    box('green', x+.07, x+.095, cy-.03, cy+.03, z0, z0+imp+rise-.05)

def wing(y0, y1, n):
    X, XI, XB = PX, PX-2.5, PX-9
    box('concf', XB, X+.32, y0, y1, 0, .35, skip='-z-x')                    # plinth
    bay = (y1-y0)/n
    for i in range(n+1):
        yc = y0+.22+i*(y1-y0-.44)/n
        box('brick', X-.22, X+.23, yc-.22, yc+.22, .35, 3.7, skip='-z+z')
        for k, (o, z) in enumerate([(.10,.62),(.05,.70)]): box('brick', X-.22-o, X+.23+o, yc-.22-o, yc+.22+o, .35 if k == 0 else .62, z, skip='-z')
    step = (y1-y0-.44)/n
    for i in range(n):
        a, b = y0+.22+i*step+.22, y0+.22+(i+1)*step-.22
        box('white', X-.10, X+.10, a, b, .35, .98, skip='-z-y+y')            # low wall
        box('white', X-.10, X+.10, a, b, 2.72, 3.7, skip='+z-y+y')           # beam panel
        grille(X+.02, a, b, .98, 2.72)
        door_arch(XI, (a+b)/2)
    box('cream', XB, XI, y0, y1, .35, 3.7, skip='-z+z-y+y-x')               # inner wall
    face('cream', [(X+.1,y1,3.69),(X+.1,y0,3.69),(XI,y0,3.69),(XI,y1,3.69)][::1] if False else [(XI,y0,3.69),(XI,y1,3.69),(X+.1,y1,3.69),(X+.1,y0,3.69)])
    for yy, s in ((y0, -1), (y1, 1)):                                        # end walls
        q = [(XB,yy,0),(XI,yy,0),(XI,yy,3.7),(XB,yy,3.7)]; face('white', q if s < 0 else q[::-1])
        a = sorted((yy, yy-s*.12)); 
    box('concd', XB-.3, X+.85, y0-.25, y1+.25, 3.7, 3.86)                   # weathered slab
    box('concd', X+.70, X+.85, y0-.25, y1+.25, 3.86, 3.98)
    box('white', XB, XI+.2, y0, y1, 3.86, 4.95, skip='-z+z-x')              # clerestory
    for i in range(n): yc = y0+(i+.5)*(y1-y0)/n; box('dark', XI+.19, XI+.215, yc-.55, yc+.55, 4.3, 4.62)
    box('concd', XB-.2, XI+.65, y0-.2, y1+.2, 4.95, 5.12)

def hall():
    x0, x1, y0, y1 = -15.5, -4.02, 33, 51
    H = 7.3
    box('brick', x0, x1, y0, y1, 0, H, skip='-z+z', top='concd')
    for z0, z1, o in ((5.55,5.70,.05),(6.35,7.1,.04)):
        box('whited', x0-o, x1+o, y0-o, y1+o, z0, z1)
    box('concd', x0-.14, x1+.14, y0-.14, y1+.14, 7.1, 7.32)
    for y in (35.2, 37.6, 40.4, 43.6, 46.4, 48.8): box('dark', x1-.01, x1+.02, y-.55, y+.55, 5.82, 6.18)
    for x in (-13, -10, -7):
        box('dark', x-.5, x+.5, y0-.02, y0+.01, 5.82, 6.18)
    box('black', -9.5, -8.9, 34.2, 38.0, 7.7, 9.6); box('steelg', -9.3, -9.1, 34.8, 34.95, 7.3, 7.7); box('steelg', -9.3, -9.1, 37.2, 37.35, 7.3, 7.7)
    for x, y in ((-13.5, 47), (-13.5, 49.2)): tube('black', (x,y,7.3), (x,y,8.9), .72, 18)

def portico():
    x0, x1, y0, y1, T = -4.02, 2.6, 35.5, 48.5, .55
    TOP = 4.75
    ex, hw, imp, rise = -.85, 1.5, 2.42, 1.42
    A3 = [(38.0, 1.28, imp, 1.3), (42.0, 1.28, imp, 1.3), (46.0, 1.28, imp, 1.3)]
    # the two end walls (the drive passes through them) and the field side with three arches
    wall_arches(x0, x1, 0, TOP, [(ex, hw, imp, rise)], lambda u, v, w: (u, y0+w, v), T, 'brick', 'cream', 'white')
    wall_arches(-x1, -x0, 0, TOP, [(-ex, hw, imp, rise)], lambda u, v, w: (-u, y1-w, v), T, 'brick', 'cream', 'white')
    wall_arches(y0+.001, y1-.001, 0, TOP, A3, lambda u, v, w: (x1+.001-w, u, v), T, 'brick', 'cream', 'white')
    # splayed plinths, white impost bands around every pier
    def pier(a0, a1, b0, b1):
        for o, z0, z1 in ((.12,0,.30),(.06,.30,.40)): box('brick', a0-o, a1+o, b0-o, b1+o, z0, z1, skip='-z')
        box('white', a0-.045, a1+.045, b0-.045, b1+.045, 2.30, 2.50)
    for ya, yb in ((y0, y0+T), (y1-T, y1)):
        pier(x0+.05, ex-hw, ya, yb); pier(ex+hw, x1, ya, yb)
    ed = [y0+T] + [e for c in A3 for e in (c[0]-c[1], c[0]+c[1])] + [y1-T]
    for i in range(0, len(ed), 2): pier(x1-T, x1, ed[i], ed[i+1])
    for z0, z1, o in ((4.22, 4.34, .035),): 
        box('whited', x0, x1+o, y0-o, y1+o, z0, z1, skip='-x')
    face('cream', [(x0,y0+T,4.6),(x0,y1-T,4.6),(x1-T,y1-T,4.6),(x1-T,y0+T,4.6)])        # ceiling
    for y in (39.9, 44.0): box('cream', x0, x1-T, y-.18, y+.18, 4.2, 4.6, skip='+z')
    face('cream', [(x0+.01,y0+T,0),(x0+.01,y1-T,0),(x0+.01,y1-T,4.6),(x0+.01,y0+T,4.6)])
    box('concf', x0, x1-.1, y0+.02, y1-.02, 0, .035, skip='-z')
    for c in (38.0, 42.0, 46.0): door_arch(x0+.01, c, .85, 2.1, .8, .05)
    box('concd', x0, x1+.62, y0-.62, y1+.62, TOP, TOP+.16, skip='-x')                  # cornice and stained parapet
    box('redp', x0, x1+.42, y0-.42, y1+.42, TOP-.10, TOP, skip='-x')
    box('concd', x0, x1+.48, y0-.48, y1+.48, TOP+.16, TOP+.52, skip='-x')

def planters():
    for y0, y1, n in ((8, 32.5, 9), (52.5, 83, 11)):
        for i in range(n):
            y = y0+(i+.5)*(y1-y0)/n; box('redp', -3.42, -2.98, y-.5, y+.5, 0, .30, skip='-z+z'); box('white', -3.46, -2.94, y-.54, y+.54, .30, .36, skip='+z'); 
            face('soil', [(-3.42,y-.5,.33),(-2.98,y-.5,.33),(-2.98,y+.5,.33),(-3.42,y+.5,.33)])
    for a, b in ((6.5, 35.2), (48.8, 86)): box('conc', -2.84, -2.70, a, b, 0, .10, skip='-z')   # kerb left
    for a, b in ((8.5, 35.2), (48.8, 86)): box('conc', 1.36, 1.48, a, b, 0, .07, skip='-z')

def minar():
    cy = 92; z = .75
    box('black', -9, 9, cy-.2, cy+2.4, 0, z, skip='-z'); box('black', -9.6, 9.6, cy-1.1, cy+2.6, 0, .25, skip='-z')
    def frame(cx, w, h, t=.34):
        for s in (-1, 1): box('whitec', *sorted((cx+s*w/2, cx+s*(w/2-t))), cy+.9, cy+1.3, z, z+h-t, skip='-z')
        box('whitec', cx-w/2, cx+w/2, cy+.9, cy+1.3, z+h-t, z+h)
    for s in (-1, 1):
        frame(s*7.4, 1.5, 1.9); frame(s*5.0, 1.6, 2.6)
        box('whitec', s*3.0-.22, s*3.0+.22, cy+.9, cy+1.3, z, z+3.3, skip='-z'); box('maroon', s*2.1-.2, s*2.1+.2, cy+1, cy+1.3, z, z+3.3, skip='-z')
    frame(0, 2.5, 3.9)
    for x in (-.45, .45): box('maroon', x-.12, x+.12, cy+1, cy+1.25, z, z+3.6, skip='-z')
    # flag podium: red tiles, white top; two poles
    box('redt', 3.9, 7.1, 54.5, 57.7, 0, .34, skip='-z', top='whitec'); box('redt', 4.7, 6.3, 55.3, 56.9, .34, .85, skip='-z', top='redt')
    tube('steel', (5.1,56.1,.85), (5.1,56.1,8.6), .045, 10); tube('steel', (5.9,56.1,.85), (5.9,56.1,7.4), .04, 10)

def academic():
    # two storeys, placed as in the school's own video: left of the drive after the veranda ends, its long front parallel to
    # the drive and facing it, the short side with windows towards the shaheed minar. drawn along x, then turned by 90 degrees
    XF, x0, x1, y0, y1 = -13, 100, 148, 0, 9.5
    turn = {'-x':'-y', '+x':'+y', '-y':'+x', '+y':'-x', '-z':'-z', '+z':'+z'}; wbox = globals()['box']
    def box(m, a0, a1, b0, b1, c0, c1, skip='', top=None, bottom=None):
        wbox(m, XF-b1, XF-b0, a0, a1, c0, c1, skip=''.join(turn[skip[k:k+2]] for k in range(0, len(skip), 2)), top=top, bottom=bottom)
    n, H = 10, 3.35; V0 = y0+2.3
    for f in range(2):
        z = .35+f*H
        box('concf', x0, x1, y0, y1, z-.2 if f else 0, z, skip='-z' if not f else '')
        box('white', x0, x1, V0, y1, z, z+H-.2, skip='-z+z')
        step = (x1-x0-.4)/n
        for i in range(n+1): xc = x0+.2+i*step; box('whited', xc-.2, xc+.2, y0, y0+.4, z, z+H-.2, skip='-z+z')
        for i in range(n):
            a, b = x0+.4+i*step, x0+(i+1)*step
            box('white', a, b, y0+.08, y0+.26, z+H-.75, z+H-.2, skip='+z-x+x')
            if f: box('white', a, b, y0+.08, y0+.26, z, z+.95, skip='-z-x+x')
            m = (a+b)/2; box('teal', m-1.0, m-.1, V0-.05, V0+.02, z, z+2.1); box('teal', m+.4, m+1.3, V0-.05, V0+.02, z+.9, z+2.1)
        box('concd', x0-.6, x1+.6, y0-.7, y1+.4, z+H-.2, z+H-.04)
    box('concd', x0, x1, y0-.1, y1, .35+2*H-.04, .35+2*H+.55, skip='-z')
    for z in (1.3, 4.6):
        for s in range(3): box('teal', x0-.03, x0+.01, V0+.9+s*2.3, V0+2+s*2.3, z, z+1.25)

def boundary():
    def run(a, b, axis, c, h=2.4):
        L = b-a; n = max(1, round(L/4))
        if axis == 'y': box('redp', c-.12, c+.12, a, b, 0, h, skip='-z', top='concd'); [box('redp', c-.22, c+.22, a+i*L/n-.2, a+i*L/n+.2, 0, h+.25, skip='-z', top='concd') for i in range(n+1)]
        else: box('redp', a, b, c-.12, c+.12, 0, h, skip='-z', top='concd'); [box('redp', a+i*L/n-.2, a+i*L/n+.2, c-.22, c+.22, 0, h+.25, skip='-z', top='concd') for i in range(n+1)]
    run(24, 70, 'x', -2.9); run(-2.9, 104, 'y', 70); run(9.8, 70, 'x', 104); run(104, 152, 'y', 9.8); run(-24, 9.8, 'x', 152); run(-2.9, 152, 'y', -24)
    # goal posts
    for gy, s in ((14, 1), (82, -1)):
        for x in (32.3, 39.7): tube('whitec', (x,gy,0), (x,gy,2.44), .06, 8); tube('whitec', (x,gy,2.3), (x,gy-s*1.4,0), .03, 6)
        tube('whitec', (32.24,gy,2.44), (39.76,gy,2.44), .06, 8)

def city():
    import random; R = random.Random(7)
    def block(x, y, w, d, h, m):
        for (p, q) in (((x,y),(x+w,y)), ((x+w,y),(x+w,y+d)), ((x+w,y+d),(x,y+d)), ((x,y+d),(x,y))):
            L = math.hypot(q[0]-p[0], q[1]-p[1]); u = round(L/3.2); v = round(h/3.1)
            face(m, [(*p,0),(*q,0),(*q,h),(*p,h)], [(0,0),(u,0),(u,v),(0,v)])
        face('roof', [(x,y,h),(x+w,y,h),(x+w,y+d,h),(x,y+d,h)])
        box('roof', x+w*.3, x+w*.55, y+d*.3, y+d*.6, h, h+2.8, skip='-z')
    spec = [(20,-2,0,0,0)]
    L = [(16,122,16,14,18.6,'cityA'),(-12,162,18,12,15.5,'cityB'),(38,126,20,14,15.5,'cityC'),(66,122,15,14,24.8,'cityA'),(-44,108,14,14,15.5,'cityC'),(-52,62,16,20,12.4,'cityB'),(-50,24,14,18,18.6,'cityA'),
         (92,18,14,16,27.9,'cityA'),(94,46,14,20,15.5,'cityB'),(92,78,16,18,21.7,'cityC'),(90,-8,12,12,12.4,'cityC'),(116,34,16,16,24.8,'cityB'),(118,66,16,18,34.1,'cityA'),(14,160,18,14,27.9,'cityC'),(-46,140,18,14,21.7,'cityA'),(50,150,16,16,27.9,'cityB'),(-80,84,18,18,24.8,'cityC'),(-76,40,16,16,18.6,'cityB'),(-66,0,14,14,15.5,'cityA')]
    for b in L: block(*b)

for f in (gate, flanks): f()
wing(7, 33, 8); wing(51, 85, 11)
hall(); portico(); planters(); minar(); academic(); boundary(); city()

# ------------------------------------------------------------------ GATE LEAVES (each hinged at local x=0, spanning +x)
LEAF = {}
def leaf(sign):
    """white painted steel leaf, 1.9 m x 2.35 m. local x from hinge 0 -> 1.88 (mirrored for the right one)"""
    global F
    keep, F = F, defaultdict(list)
    W, H, z0 = 1.885, 2.36, .06
    m = lambda x: x*sign
    def bx(mat, x0, x1, y0, y1, a, b): xx = sorted((m(x0), m(x1))); box(mat, xx[0], xx[1], y0, y1, a, b)
    r = .028
    bx('steel', 0, .056, -r, r, z0, H); bx('steel', W-.056, W, -r, r, z0, H)
    for z in (z0, H-.056): bx('steel', .056, W-.056, -r, r, z, z+.056)
    bx('steel', .056, W-.056, -.02, .02, 1.12, 1.16); bx('steel', .056, W-.056, -.02, .02, 1.98, 2.02); bx('steel', .056, W-.056, -.018, .018, .36, .39)
    n = 17
    for i in range(1, n):
        x = .056+i*(W-.112)/n
        tube('steel', (m(x),0,z0+.05), (m(x),0,1.13), .0095, 7, False); tube('steel', (m(x),0,2.0), (m(x),0,H-.03), .0095, 7, False)
    x0 = .63 if sign > 0 else .056
    if sign > 0:
        bx('steel', .60, .64, -.02, .02, z0, H-.05)
        for i in range(1, 6): x = .056+i*(.60-.056)/6; tube('steel', (m(x),0,1.13), (m(x),0,2.0), .0095, 7, False)
    bx('sheet', x0, W-.056, -.012, -.006, 1.14, 2.0)
    if sign < 0:
        for a, b, t in ((.16,.72,0),(1.0,1.78,1)):
            xx = sorted((m(a), m(b))); face('sign', [(xx[0],-.034,2.06),(xx[1],-.034,2.06),(xx[1],-.034,2.27),(xx[0],-.034,2.27)], [(0,0),(1,0),(1,1),(0,1)])
            face('steel', [(xx[1],-.032,2.06),(xx[0],-.032,2.06),(xx[0],-.032,2.27),(xx[1],-.032,2.27)])
    for z in (.35, 1.25, 2.1): tube('steelg', (0,0,z-.06), (0,0,z+.06), .036, 10)
    if sign > 0: bx('steelg', W-.02, W+.05, -.05, -.03, 1.02, 1.08); bx('steelg', W-.16, W+.02, -.05, -.03, 1.03, 1.055); bx('brass', W-.05, W+.03, -.085, -.05, .92, 1.01)
    out, F = F, keep
    return out
LEAF['leafL'] = leaf(1); LEAF['leafR'] = leaf(-1)
