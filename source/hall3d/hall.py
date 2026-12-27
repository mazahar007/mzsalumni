# The memory hall: one eighth (a wedge of the octagonal hall + one decade wing), repeated 8 times around the centre.
# Metres, x sideways, y outwards along the wing, z up. Usage: python hall.py  -> out/hall.blend
import bpy, math
T = math.tan(math.pi/8)
AP, TH, H = 8.0, .6, 5.6                 # apothem of the hall, wall thickness, wall height
AW, AS = 1.6, 2.7                        # arch half width, springing height
WH, WZ, Y0, BAY, N = 2.7, 4.4, 8.6, 4.0, 5   # wing half width, height, start, bay length, bays a side
Y1 = Y0 + 1 + N*BAY + 1
MATS = ['brick','white','cream','floor','hallfloor','carpet','wood','brass','glass','lamp','seat','ceil']
faces = {m: [] for m in MATS}            # each face: list of points, already facing the right way
def nrm(p):
    n = [0,0,0]
    for i in range(len(p)):
        a, b = p[i], p[(i+1)%len(p)]
        n[0] += (a[1]-b[1])*(a[2]+b[2]); n[1] += (a[2]-b[2])*(a[0]+b[0]); n[2] += (a[0]-b[0])*(a[1]+b[1])
    return n
def F(m, p, look):
    n = nrm(p); faces[m].append(p if sum(a*b for a,b in zip(n,look)) >= 0 else p[::-1])
def box(m, x0,x1,y0,y1,z0,z1, skip='', b=0):
    x0,x1 = sorted((x0,x1)); y0,y1 = sorted((y0,y1))
    if b:                                # chamfered edges: small highlights
        i = [(x0+b,x1-b),(y0+b,y1-b),(z0+b,z1-b)]; o = [(x0,x1),(y0,y1),(z0,z1)]
        for ax in range(3):
            u, v = [k for k in range(3) if k != ax]
            for s in (0,1):
                if ('xyz'[ax] + '-+'[s]) in skip: continue
                q = []
                for a,c in ((0,0),(1,0),(1,1),(0,1)):
                    p = [0,0,0]; p[ax] = o[ax][s]; p[u] = i[u][a]; p[v] = i[v][c]; q.append(tuple(p))
                d = [0,0,0]; d[ax] = 2*s-1; F(m, q, d)
        for ax in range(3):
            u, v = [k for k in range(3) if k != ax]
            for a in (0,1):
                for c in (0,1):
                    if ('xyz'[u] + '-+'[a]) in skip or ('xyz'[v] + '-+'[c]) in skip: continue
                    P = lambda e, w: tuple((i[ax][e] if k == ax else (o[u][a] if w == 0 else i[u][a]) if k == u else (i[v][c] if w == 0 else o[v][c])) for k in range(3))
                    d = [0,0,0]; d[u] = 2*a-1; d[v] = 2*c-1; F(m, [P(0,0),P(1,0),P(1,1),P(0,1)], d)
        return
    for k,p,d in (('x-',[(x0,y0,z0),(x0,y1,z0),(x0,y1,z1),(x0,y0,z1)],(-1,0,0)),('x+',[(x1,y0,z0),(x1,y1,z0),(x1,y1,z1),(x1,y0,z1)],(1,0,0)),
                  ('y-',[(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1)],(0,-1,0)),('y+',[(x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)],(0,1,0)),
                  ('z-',[(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0)],(0,0,-1)),('z+',[(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],(0,0,1))):
        if k not in skip: F(m,p,d)
def ringstrip(m, prof, look):            # a profile (y,z) swept along one side of the octagon, mitred at the corners
    for (a,b),(c,d) in zip(prof, prof[1:]): F(m, [(-a*T,a,b),(a*T,a,b),(c*T,c,d),(-c*T,c,d)], look((a+c)/2,(b+d)/2) if callable(look) else look)
def arc(r, z, n=20, x=0): return [(x - r*math.cos(math.pi*i/n), z + r*math.sin(math.pi*i/n)) for i in range(n+1)]
def archwall(m, y, hw, top, aw, az, look, z0=0):
    F(m, [(-hw,y,z0),(-aw,y,z0),(-aw,y,az),(-aw,y,top),(-hw,y,top)], look); F(m, [(hw,y,z0),(aw,y,z0),(aw,y,az),(aw,y,top),(hw,y,top)], look)
    a = arc(aw, az)
    for p,q in zip(a,a[1:]): F(m, [(p[0],y,p[1]),(q[0],y,q[1]),(q[0],y,top),(p[0],y,top)], look)
def archtrim(m, y, d, aw, az, w):        # raised band round an arch; d = which way it sticks out
    yo = y + d*.05; s = (0,d,0)
    for sx in (-1,1):
        x = sorted((sx*aw, sx*(aw+w))); box(m, x[0], x[1], y, yo, 0, az, 'z- z+ ' + ('y+ ' if d < 0 else 'y- ') + ('x-' if sx > 0 else 'x+'))
    I, O = arc(aw,az), arc(aw+w,az)
    for i in range(len(I)-1):
        a,b,c,e = I[i],I[i+1],O[i+1],O[i]
        F(m, [(a[0],yo,a[1]),(b[0],yo,b[1]),(c[0],yo,c[1]),(e[0],yo,e[1])], s)
        F(m, [(e[0],yo,e[1]),(c[0],yo,c[1]),(c[0],y,c[1]),(e[0],y,e[1])], (c[0]+e[0], 0, c[1]+e[1]-2*az))
def soffit(m, y0, y1, aw, az):
    P = [(-aw,0)] + arc(aw,az) + [(aw,0)]
    for a,b in zip(P,P[1:]): F(m, [(a[0],y0,a[1]),(b[0],y0,b[1]),(b[0],y1,b[1]),(a[0],y1,a[1])], (-(a[0]+b[0]), 0, 2*az*.8-(a[1]+b[1]) if a[1] >= az else 0))

# ---- hall ----
F('hallfloor', [(0,0,0),(AP*T,AP,0),(-AP*T,AP,0)], (0,0,1))
archwall('brick', AP, AP*T, H, AW, AS, (0,-1,0)); soffit('white', AP-.05, Y0+.05, AW, AS); F('floor', [(-AW,AP,0),(AW,AP,0),(AW,Y0,0),(-AW,Y0,0)], (0,0,1))
archtrim('white', AP, -1, AW, AS, .24)
for s in (-1,1):
    box('white', s*(AW-.0), s*(AW+.32), AP-.11, AP, AS-.14, AS+.04, 'y+', .012)             # impost
    x = s*AP*T; y = AP                                                                       # half a corner pier, mitred with its neighbour
    w, d = .34, .16; x0 = x - s*w; xi = s*(AP-d)*T
    for z0,z1,e,m in ((0,.42,.05,'white'),(.42,H-.75,0,'brick'),(H-.75,H-.55,.05,'white')):
        xa, ya = x0 - s*e, AP-d-e; xb = s*ya*T
        F(m, [(xa,ya,z0),(xb,ya,z0),(xb,ya,z1),(xa,ya,z1)], (0,-1,0)); F(m, [(xa,ya,z0),(xa,AP,z0),(xa,AP,z1),(xa,ya,z1)], (-s,0,0))
        F(m, [(xa,ya,z1),(xb,ya,z1),(x,AP,z1),(xa,AP,z1)], (0,0,1)); F(m, [(xa,ya,z0),(xb,ya,z0),(x,AP,z0),(xa,AP,z0)], (0,0,-1))
    a, b = s*(AW+.24), x0                                                                    # skirting and picture rail
    box('white', a, b, AP-.035, AP, 0, .32, 'y+ z-'); box('white', a, b, AP-.03, AP, 3.42, 3.5, 'y+')
ringstrip('white', [(AP,H-.55),(AP-.06,H-.55),(AP-.06,H-.42),(AP-.14,H-.3),(AP-.14,H-.24),(AP-.34,H-.1),(AP-.36,H),(AP-.36,H+.08)], lambda y,z: (0,-1,-.4))
ringstrip('white', [(AP-.36,H+.08),(AP-.30,H+.08),(AP-.30,H-.02),(AP+.0,H-.02)], (0,.2,1))    # gutter that hides the cove light
R0, RT, ZT = AP, 2.5, 8.9                                                                   # dome: quarter ellipse up to the lantern
dome = [(RT+(R0-RT)*math.cos(t*math.pi/2/10), H-.02+(ZT-H)*math.sin(t*math.pi/2/10)) for t in range(11)]
ringstrip('ceil', dome, lambda y,z: (0,-y,-2.2))
for s in (-1,1):                                                                            # ribs along the edges of the dome
    for (a,b),(c,d) in zip(dome,dome[1:]):
        p = lambda y,z,w,o: (s*((y-o)*T-w*(1 if w else 0)), y-o, z-o*.6)
        F('white', [p(a,b,.11,.09),p(a,b,0,.09),p(c,d,0,.09),p(c,d,.11,.09)], (0,-a,-2.2)); F('white', [p(a,b,.11,.09),p(c,d,.11,.09),p(c,d,.11,0),p(a,b,.11,0)], (-s,0,0))
ringstrip('white', [(RT,ZT-.02),(RT-.1,ZT-.12),(RT-.1,ZT-.02),(RT-.02,ZT),(RT-.02,ZT+.9)], (0,-1,-.3))
F('glass', [(0,0,ZT+.9),(RT*T,RT,ZT+.9),(-RT*T,RT,ZT+.9)], (0,0,-1))
for s in (0,): box('white', -.03, .03, .0, RT, ZT+.84, ZT+.9, 'z+ y- y+')
ringstrip('white', [(1.3,ZT+.9),(1.3,ZT+.84),(1.24,ZT+.84),(1.24,ZT+.9)], (0,0,-1))
# pedestal for the school bell
ringstrip('white', [(.78,0),(.78,.14),(.70,.18)], (0,1,.3)); ringstrip('brick', [(.66,.18),(.66,.72)], (0,1,0)); ringstrip('white', [(.70,.18),(.66,.18)], (0,0,1))
ringstrip('white', [(.66,.72),(.74,.76),(.74,.86),(0,.86)], lambda y,z: (0,1,.4))
# ring lamp under the dome: a brass hoop with one glowing globe a side
def tube(m, pts, r, n=8):
    for (p,q) in zip(pts,pts[1:]):
        d = [q[i]-p[i] for i in range(3)]; L = math.sqrt(sum(c*c for c in d)); d = [c/L for c in d]
        up = (0,0,1) if abs(d[2]) < .9 else (0,1,0); u = (d[1]*up[2]-d[2]*up[1], d[2]*up[0]-d[0]*up[2], d[0]*up[1]-d[1]*up[0]); l = math.sqrt(sum(c*c for c in u)); u = [c/l for c in u]; v = (d[1]*u[2]-d[2]*u[1], d[2]*u[0]-d[0]*u[2], d[0]*u[1]-d[1]*u[0])
        for i in range(n):
            a, b = 2*math.pi*i/n, 2*math.pi*(i+1)/n; o = lambda t: [r*(math.cos(t)*u[k]+math.sin(t)*v[k]) for k in range(3)]; A, B = o(a), o(b)
            F(m, [tuple(p[k]+A[k] for k in range(3)),tuple(p[k]+B[k] for k in range(3)),tuple(q[k]+B[k] for k in range(3)),tuple(q[k]+A[k] for k in range(3))], [A[k]+B[k] for k in range(3)])
def ball(m, c, r, n=12, h=8):
    P = lambda i,j: (c[0]+r*math.sin(math.pi*j/h)*math.cos(2*math.pi*i/n), c[1]+r*math.sin(math.pi*j/h)*math.sin(2*math.pi*i/n), c[2]+r*math.cos(math.pi*j/h))
    for j in range(h):
        for i in range(n):
            q = [P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1)]
            if j == 0: q = [q[0],q[2],q[3]]
            if j == h-1: q = [q[0],q[1],q[2]]
            F(m, q, [sum(p[k] for p in q)/len(q)-c[k] for k in range(3)])
RL, ZL = 2.5, 4.75
tube('brass', [(RL*math.sin(a*math.pi/24), RL*math.cos(a*math.pi/24), ZL) for a in range(-3,4)], .035)
for a in (-1.5,1.5):
    x, y = RL*math.sin(a*math.pi/24), RL*math.cos(a*math.pi/24); tube('brass', [(x,y,ZL),(x,y,ZL+.12)], .05); ball('lamp', (x,y,ZL+.23), .12)
tube('brass', [(0,RL,ZL),(0,1.24,ZT+.85)], .012, 5)

# ---- wing ----
CX = .85                                                                                    # half width of the carpet
F('floor', [(-WH,Y0,0),(-CX,Y0,0),(-CX,Y1,0),(-WH,Y1,0)], (0,0,1)); F('floor', [(CX,Y0,0),(WH,Y0,0),(WH,Y1,0),(CX,Y1,0)], (0,0,1))
F('carpet', [(-CX,Y0,0),(CX,Y0,0),(CX,Y1,0),(-CX,Y1,0)], (0,0,1))
archwall('cream', Y0, WH, WZ, AW, AS, (0,1,0)); archtrim('white', Y0, 1, AW, AS, .2)
SK = .75                                                                                    # half width of the roof light
for s in (-1,1):
    F('cream', [(s*WH,Y0,.8),(s*WH,Y1,.8),(s*WH,Y1,WZ),(s*WH,Y0,WZ)], (-s,0,0)); F('brick', [(s*WH,Y0,0),(s*WH,Y1,0),(s*WH,Y1,.8),(s*WH,Y0,.8)], (-s,0,0))
    F('ceil', [(s*SK,Y0,WZ),(s*WH,Y0,WZ),(s*WH,Y1,WZ),(s*SK,Y1,WZ)], (0,0,-1))
    F('white', [(s*SK,Y0,WZ),(s*SK,Y1,WZ),(s*SK,Y1,WZ+.55),(s*SK,Y0,WZ+.55)], (-s,0,0))
    pr = [(.0,WZ-.34),(.05,WZ-.34),(.05,WZ-.24),(.13,WZ-.12),(.22,WZ-.08),(.22,WZ)]             # cornice
    for (a,b),(c,d) in zip(pr,pr[1:]): F('white', [(s*(WH-a),Y0,b),(s*(WH-a),Y1,b),(s*(WH-c),Y1,d),(s*(WH-c),Y0,d)], (-s,0,-.5))
    ys = [Y0+1+i*BAY for i in range(N+1)]
    for i,y in enumerate(ys):                                                               # brick piers between the batches
        a, b = y-.2, y+.2
        box('brick', s*(WH-.14), s*WH, a, b, .3, WZ-.6, ('x+' if s>0 else 'x-')+' z- z+', .012)
        box('white', s*(WH-.18), s*WH, a-.04, b+.04, 0, .3, ('x+' if s>0 else 'x-')+' z-', .012); box('white', s*(WH-.18), s*WH, a-.04, b+.04, WZ-.6, WZ-.34, ('x+' if s>0 else 'x-'), .012)
    segs = [(Y0,ys[0]-.2)] + [(ys[i]+.2,ys[i+1]-.2) for i in range(N)] + [(ys[-1]+.2,Y1)]
    for a,b in segs:
        box('white', s*(WH-.05), s*WH, a, b, .78, .86, ('x+' if s>0 else 'x-')+' y- y+'); box('white', s*(WH-.03), s*WH, a, b, 0, .16, ('x+' if s>0 else 'x-')+' y- y+ z-')
    for i in range(N):                                                                      # picture lamp over every batch
        y = Y0+1+(i+.5)*BAY; X = s*(WH-.42)
        for dy in (-.7,.7): tube('brass', [(s*WH,y+dy,3.12),(s*(WH-.2),y+dy,3.26),(X,y+dy,3.2)], .011, 6)
        for k in range(8):                                                                  # half round shade, open towards the wall and down
            t0, t1 = math.pi*(-.1+k*.135), math.pi*(-.1+(k+1)*.135); p = lambda t: (X - s*.055*math.cos(t), 3.17+.055*math.sin(t))
            a, b = p(t0), p(t1); q = [(a[0],y-.95,a[1]),(a[0],y+.95,a[1]),(b[0],y+.95,b[1]),(b[0],y-.95,b[1])]; o = (-s*(math.cos(t0)+math.cos(t1)),0,math.sin(t0)+math.sin(t1)); F('brass', q, o); F('brass', q, [-c for c in o])
        F('lamp', [(X-s*.035,y-.93,3.155),(X+s*.035,y-.93,3.155),(X+s*.035,y+.93,3.155),(X-s*.035,y+.93,3.155)], (0,0,-1))
for i in range(N+1):                                                                        # beams across the roof light
    y = Y0+1+i*BAY; box('white', -SK, SK, y-.1, y+.1, WZ, WZ+.2, 'x- x+', 0); box('white', -WH+.22, -SK, y-.12, y+.12, WZ-.1, WZ, 'z+ x-'); box('white', SK, WH-.22, y-.12, y+.12, WZ-.1, WZ, 'z+ x+')
for y in [Y0+k for k in range(1,int(Y1-Y0))]: box('white', -SK, SK, y-.02, y+.02, WZ+.49, WZ+.55, 'z+ x- x+')
box('white', -.02, .02, Y0, Y1, WZ+.49, WZ+.55, 'z+ y- y+')
F('glass', [(-SK,Y0,WZ+.55),(SK,Y0,WZ+.55),(SK,Y1,WZ+.55),(-SK,Y1,WZ+.55)], (0,0,-1))
for y in (Y0,Y1): F('white', [(-SK,y,WZ),(SK,y,WZ),(SK,y,WZ+.55),(-SK,y,WZ+.55)], (0,1 if y == Y0 else -1,0))
# end wall: an arched niche for the big decade number
NW, NS, ND = 1.35, 2.1, .45
archwall('brick', Y1, WH, WZ, NW, NS, (0,-1,0)); archtrim('white', Y1, -1, NW, NS, .2); soffit('cream', Y1-.05, Y1+ND, NW, NS)
A = arc(NW,NS); F('cream', [(-NW,Y1+ND,0),(NW,Y1+ND,0)] + [(p[0],Y1+ND,p[1]) for p in A[::-1]], (0,-1,0)); F('floor', [(-NW,Y1,0),(NW,Y1,0),(NW,Y1+ND,0),(-NW,Y1+ND,0)], (0,0,1))
pr = [(.0,WZ-.34),(.05,WZ-.34),(.05,WZ-.24),(.13,WZ-.12),(.22,WZ-.08),(.22,WZ)]
for (a,b),(c,d) in zip(pr,pr[1:]):
    F('white', [(-WH+a,Y1-a,b),(WH-a,Y1-a,b),(WH-c,Y1-c,d),(-WH+c,Y1-c,d)], (0,-1,-.5)); F('white', [(-WH+a,Y0+a,b),(WH-a,Y0+a,b),(WH-c,Y0+c,d),(-WH+c,Y0+c,d)], (0,1,-.5))
# benches
for i in (1,3):
    y = Y0+1+(i+.5)*BAY
    box('seat', -.27, .27, y-.8, y+.8, .38, .47, '', .02); box('wood', -.24, .24, y-.76, y+.76, .31, .38, 'z+', .006)
    for sx in (-1,1):
        for sy in (-1,1): box('wood', sx*.21-.03, sx*.21+.03, y+sy*.68-.03, y+sy*.68+.03, 0, .31, 'z- z+', .005)

if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    V, I, FF, MI = [], {}, [], []
    def vi(p):
        k = tuple(round(c,5) for c in p)
        if k not in I: I[k] = len(V); V.append(k)
        return I[k]
    for mi,m in enumerate(MATS):
        for p in faces[m]:
            f = [vi(q) for q in p]; g = [f[i] for i in range(len(f)) if f[i] != f[i-1]]
            if len(set(g)) == len(g) >= 3: FF.append(g); MI.append(mi)
    me = bpy.data.meshes.new('hall'); me.from_pydata(V, [], FF)
    for m in MATS: me.materials.append(bpy.data.materials.new(m))
    me.polygons.foreach_set('material_index', MI)
    # colour UVs in metres, taken from the direction a face looks
    uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        n = p.normal; a = max(range(3), key=lambda k: abs(n[k]))
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv = (c.y,c.z) if a == 0 else (c.x,c.z) if a == 1 else (c.x,c.y)
    o = bpy.data.objects.new('hall', me); sc.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
    lm = me.uv_layers.new(name='LM'); me.uv_layers.active = lm
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=.0012, area_weight=0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.0012, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    me = o.data; lm = me.uv_layers['LM']
    A3 = sum(p.area for p in me.polygons); A2 = 0
    for p in me.polygons:
        q = [lm.data[i].uv for i in p.loop_indices]; A2 += abs(sum(q[i-1].x*q[i].y-q[i].x*q[i-1].y for i in range(len(q))))/2
    print('faces', len(me.polygons), 'area', round(A3), 'map used', round(A2,2), 'px/m at 2048', round(2048*math.sqrt(A2/A3)))
    bpy.ops.wm.save_as_mainfile(filepath='out/hall.blend')
