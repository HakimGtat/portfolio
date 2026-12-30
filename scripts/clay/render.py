# Renders one clay model with Blender (pip install bpy): python render.py calendar 840 840 72 out/calendar.png
import bpy, bmesh, math, sys, random
from mathutils import Vector, noise, Matrix
name, W, H, SPP, OUT = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
# The site's own colours, as clay. Linear RGB, a little darker than the flat ones so the light can lift them.
SITE = {'tangerine': (0.9, 0.15, 0.04), 'teal': (0.01, 0.34, 0.27), 'grape': (0.17, 0.085, 0.74), 'sun': (0.9, 0.47, 0.04), 'pale': (0.74, 0.70, 0.64), 'plum': (0.055, 0.032, 0.16), 'ink': (0.02, 0.013, 0.045)}
# Which of them each model is made of: main colour, second colour, accent, details.
DRESS = {
    'calendar': ('tangerine', 'grape', 'sun', 'tangerine'), 'lock': ('grape', 'sun', 'pale', 'grape'), 'laptop': ('teal', 'grape', 'sun', 'tangerine'),
    'book': ('tangerine', 'teal', 'sun', 'tangerine'), 'coin': ('sun', 'teal', 'tangerine', 'sun'), 'lens': ('grape', 'teal', 'sun', 'grape'),
    'letter': ('tangerine', 'teal', 'sun', 'tangerine'), 'briefcase': ('teal', 'tangerine', 'sun', 'grape'), 'spill': ('tangerine', 'teal', 'sun', 'tangerine'),
}
main, second, accent, detail = DRESS.get(name.split('-')[0], ('tangerine', 'teal', 'sun', 'grape'))
C = {**SITE, 'red': SITE[main], 'green': SITE[second], 'pink': SITE[accent], 'detail': SITE[detail]}

def mat(col):
    if col in bpy.data.materials: return bpy.data.materials[col]
    m = bpy.data.materials.new(col); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links
    b = n['Principled BSDF']; b.inputs['Roughness'].default_value = 0.62
    b.inputs['Subsurface Weight'].default_value = 0.12; b.inputs['Subsurface Radius'].default_value = (0.05, 0.03, 0.02)
    b.inputs['Specular IOR Level'].default_value = 0.35
    tc = n.new('ShaderNodeTexCoord')
    # slightly uneven pigment
    pn = n.new('ShaderNodeTexNoise'); pn.inputs['Scale'].default_value = 3; pn.inputs['Detail'].default_value = 4
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    c = C[col]; mix.inputs[6].default_value = (*[x * 0.86 for x in c], 1); mix.inputs[7].default_value = (*[min(1, x * 1.1) for x in c], 1)
    l.new(tc.outputs['Object'], pn.inputs['Vector']); l.new(pn.outputs['Fac'], mix.inputs[0]); l.new(mix.outputs[2], b.inputs['Base Color'])
    # fingerprints: fine ridges, only in patches
    wv = n.new('ShaderNodeTexWave'); wv.wave_type = 'RINGS'; wv.inputs['Scale'].default_value = 9; wv.inputs['Distortion'].default_value = 5; wv.inputs['Detail'].default_value = 1; wv.inputs['Detail Scale'].default_value = 0.6
    vo = n.new('ShaderNodeTexNoise'); vo.inputs['Scale'].default_value = 2.3
    rp = n.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].position = 0.52; rp.color_ramp.elements[1].position = 0.66
    mu = n.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'
    gr = n.new('ShaderNodeTexNoise'); gr.inputs['Scale'].default_value = 26; gr.inputs['Detail'].default_value = 5
    ad = n.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = 0.7
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.42; bp.inputs['Distance'].default_value = 0.02
    for t in (wv, vo, gr): l.new(tc.outputs['Object'], t.inputs['Vector'])
    l.new(vo.outputs['Fac'], rp.inputs['Fac']); l.new(wv.outputs['Fac'], mu.inputs[0]); l.new(rp.outputs['Color'], mu.inputs[1])
    l.new(gr.outputs['Fac'], ad.inputs[0]); l.new(mu.outputs[0], ad.inputs[2]); l.new(ad.outputs[0], bp.inputs['Height']); l.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

seedn = [0]
def finish(o, col, lump=0.03, vox=0.025):
    """Fuse, soften and push the surface around the way fingers would."""
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = vox
    s = o.modifiers.new('s', 'SMOOTH'); s.factor = 0.5; s.iterations = 5
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
    seedn[0] += 1; off = Vector((seedn[0] * 7.1, seedn[0] * 3.3, 0))
    ns = [v.normal.copy() for v in me.vertices]
    for v, nn in zip(me.vertices, ns):
        d = noise.noise(v.co * 1.6 + off) * lump + noise.noise(v.co * 4.5 + off) * lump * 0.5
        # thumb dents
        k = noise.noise(v.co * 2.4 + off * 2)
        if k > 0.28: d -= (k - 0.28) * lump * 2.4
        v.co += nn * d
    for p in me.polygons: p.use_smooth = True
    me.materials.clear(); me.materials.append(mat(col)); return o

def box(col, size, loc, rot=(0, 0, 0), r=0.08, **k):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = 5; return finish(o, col, **k)
def cyl(col, r, h, loc, rot=(0, 0, 0), bev=0.05, **k):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=64, location=loc, rotation=rot); o = bpy.context.object
    b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 4; return finish(o, col, **k)
def ball(col, r, loc, sq=(1, 1, 1), **k):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=48, ring_count=24); o = bpy.context.object; o.scale = sq; return finish(o, col, **k)
def tube(col, pts, r, closed=False, loc=(0, 0, 0), rot=(0, 0, 0), **k):
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 6; cu.use_fill_caps = True
    s = cu.splines.new('NURBS'); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    s.use_cyclic_u = closed; s.use_endpoint_u = True; s.order_u = 3; s.resolution_u = 10
    o = bpy.data.objects.new('c', cu); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    bpy.context.view_layer.update()
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target='MESH'); return finish(bpy.context.object, col, **k)
def poly(col, pts, depth, loc, rot=(0, 0, 0), bev=0.05, **k):
    me = bpy.data.meshes.new('p'); bm = bmesh.new(); vs = [bm.verts.new((x, y, 0)) for x, y in pts]; f = bm.faces.new(vs)
    e = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[v for v in e['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('p', me); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 4; b.limit_method = 'ANGLE'; bpy.context.view_layer.update(); return finish(o, col, **k)
def place(objs, rot=(0, 0, 0), loc=(0, 0, 0)):
    M = Matrix.Translation(loc) @ (Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X'))
    bpy.context.view_layer.update()
    for o in objs: o.matrix_world = M @ o.matrix_world
R = math.radians
heart = [(0.0, -0.42)] + [(0.026 * 16 * math.sin(t) ** 3, 0.026 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in [math.pi + i * 2 * math.pi / 40 for i in range(1, 40)]]
cam = dict(z=1.16, w=3.9)

if name == 'calendar':
    # built flat facing -Y, then leaned back
    a = [box('pale', (2.3, .22, 2.0), (0, 0, 1.0), r=.1), box('red', (2.4, .3, .52), (0, -.03, 2.02), r=.12)]
    for x in (-.65, .65): a.append(tube('green', [(x, -.24, 1.95), (x, -.36, 2.2), (x, -.1, 2.46), (x, .16, 2.25), (x, .16, 2.0)], .065))
    random.seed(4)
    for i in range(4):
        for j in range(3):
            x, z = -.8 + i * .53, 1.42 - j * .49
            if (i, j) == (2, 1): a.append(poly('red', [(p * .74, q * .74) for p, q in heart], .13, (x, -.1, z), (R(90), 0, R(4)), bev=.04, vox=.014, lump=.012))
            else: a.append(ball('green', .13, (x + random.uniform(-.03, .03), -.13, z + random.uniform(-.02, .02)), (1.1, .55, 1), vox=.014, lump=.02))
    place(a, (R(-11), 0, R(-14)), (0, .15, .03))
if name == 'lock':
    a = [tube('green', [(-.52, 0, 1.0), (-.52, 0, 1.75), (-.45, 0, 2.3), (0, 0, 2.5), (.45, 0, 2.3), (.52, 0, 1.75), (.52, 0, 1.0)], .16), box('red', (1.75, .75, 1.5), (0, 0, .75), r=.24, lump=.05)]
    a.append(tube('pale', [(-.42, 0, .78), (-.28, 0, .62), (-.12, 0, .45), (.1, 0, .72), (.45, 0, 1.1)], .1, loc=(0, -.4, 0), vox=.018, lump=.015))
    place(a, (0, 0, R(18)))
if name == 'laptop':
    a = [box('red', (2.6, 1.75, .2), (0, 0, .1), r=.08)]
    for r in range(3):
        for c in range(7): a.append(box('pale', (.24, .2, .1), (-.92 + c * .307, -.12 + r * .29, .23), r=.04, vox=.014, lump=.014))
    a.append(box('pale', (.7, .32, .06), (0, -.58, .21), r=.03, vox=.015, lump=.01))
    s = [box('red', (2.6, .2, 1.75), (0, 0, .87), r=.1), box('pale', (2.2, .08, 1.35), (0, -.12, .9), r=.04)]
    for j in range(4):
        z = 1.34 - j * .29
        s.append(ball('detail' if j in (0, 2) else 'green', .09, (-.82, -.18, z), (1, .6, 1), vox=.012, lump=.01))
        s.append(tube('green', [(-.6, -.17, z), (0, -.17, z + .02), ([.7, .35, .8, .5][j], -.17, z)], .05, vox=.012, lump=.01))
    place(s, (R(-14), 0, 0), (0, .85, .12)); place(a + s, (0, 0, R(-20)), (0, -.1, 0))
if name == 'book':
    a = [box('pale', (2.15, 1.5, .5), (.05, -.03, .36), r=.05), box('red', (2.35, 1.65, .13), (0, 0, .07), r=.05), box('red', (2.35, 1.65, .13), (0, 0, .66), r=.05), box('red', (.16, 1.65, .7), (-1.12, 0, .36), r=.07)]
    for z in (.26, .37, .48): a.append(tube('green', [(-.95, -.79, z), (0, -.8, z + .01), (1.1, -.79, z)], .012, vox=.01, lump=.004))
    m = [cyl('green', .5, .86, (.15, 0, 1.17), bev=.1, lump=.035), tube('green', [(.58, 0, 1.4), (.95, 0, 1.42), (1.0, 0, 1.12), (.85, 0, .92), (.55, 0, .95)], .09), cyl('pale', .41, .06, (.15, 0, 1.6), bev=.02, vox=.015)]
    a += m
    a.append(tube('pale', [(.1, 0, 1.75), (.28, 0, 1.92), (.02, 0, 2.12), (.26, 0, 2.32), (.1, 0, 2.52)], .055, vox=.014, lump=.01))
    place(a, (0, 0, R(17)))
if name == 'coin':
    big = [(0, 0)] + [(1.12 * math.cos(t), 1.12 * math.sin(t)) for t in [R(75 + i * (315 / 60)) for i in range(61)]]
    big = [(0, 0)] + [(1.12 * math.cos(R(80 + i * 5)), 1.12 * math.sin(R(80 + i * 5))) for i in range(0, 62)]
    a = [poly('red', big, .34, (0, .17, 1.12), (R(90), 0, 0), bev=.08, lump=.04)]
    a.append(tube('pale', [(.22, 0, .32), (.0, 0, .46), (-.26, 0, .3), (-.2, 0, .06), (.04, 0, -.04), (.26, 0, -.16), (.2, 0, -.42), (-.04, 0, -.5), (-.28, 0, -.36)], .075, loc=(-.2, -.2, 1.02), vox=.014, lump=.012))
    a.append(tube('pale', [(0, 0, .62), (0, 0, 0), (0, 0, -.68)], .055, loc=(-.2, -.2, 1.0), vox=.014, lump=.01))
    place(a, (R(-6), 0, R(-16)), (-.2, .25, .02))
    w = [(0, 0)] + [(1.05 * math.cos(R(i * 5)), 1.05 * math.sin(R(i * 5))) for i in range(0, 11)]
    place([poly('pink', w, .32, (0, 0, 0), bev=.07)], (0, 0, R(200)), (1.42, -.35, .02))
    for i, r in enumerate((.36, .35, .37)): cyl('green', r, .16, (-1.25 + .04 * i, -.75, .09 + i * .165), bev=.05, vox=.018, lump=.018)
if name == 'lens':
    a = [box('pale', (1.9, .18, 2.3), (0, 0, 1.15), r=.07)]
    for j in range(6):
        z = 1.95 - j * .32; L = [.6, .35, .65, .5, .62, .2][j]
        a.append(tube('green', [(-.66, -.12, z), (0, -.12, z + .02), (L, -.12, z)], .06, vox=.014, lump=.014))
    a.append(tube('pink', [(-.7, -.1, .99), (0, -.1, .99), (.7, -.1, .99)], .13, vox=.02, lump=.01))
    place(a, (R(-9), 0, R(12)), (-.25, .3, .02))
    ring = [(.62 * math.cos(R(i * 20)), 0, .62 * math.sin(R(i * 20))) for i in range(18)]
    b = [tube('red', ring, .13, closed=True), tube('red', [(.45, 0, -.5), (.75, 0, -.82), (1.05, 0, -1.14)], .17)]
    place(b, (R(-6), 0, R(6)), (.18, -.55, 1.33))
if name == 'spill':
    m = [cyl('green', .62, 1.15, (0, 0, .6), bev=.12, lump=.04), cyl('pale', .47, .1, (0, 0, 1.16), bev=.03, vox=.016, lump=.01), tube('green', [(.55, 0, .95), (1.05, 0, .98), (1.1, 0, .6), (.95, 0, .3), (.52, 0, .33)], .11)]
    place(m, (0, 0, R(70))); place(m, (0, R(-97), R(52)), (.95, .5, .62))
    place([poly('pale', [((.75 + .16 * math.sin(i * .9) + .1 * math.cos(i * 1.7)) * math.cos(i * math.pi / 18) * 1.25, (.75 + .16 * math.sin(i * .9)) * math.sin(i * math.pi / 18) * .8) for i in range(36)], .12, (0, 0, 0), bev=.05, lump=.03)], (0, 0, 0), (-.3, -.75, .01))
if name == 'letter':
    a = [box('pale', (2.6, .2, 1.75), (0, 0, .88), r=.09)]
    a.append(tube('red', [(-1.2, 0, 1.62), (-.6, 0, 1.15), (0, 0, .72), (.6, 0, 1.15), (1.2, 0, 1.62)], .075, loc=(0, -.13, 0), vox=.016, lump=.014))
    a.append(poly('red', [(x * 1.15, y * 1.15) for x, y in heart], .16, (0, -.1, .7), (R(90), 0, R(-5)), bev=.05, vox=.015, lump=.015))
    place(a, (R(-12), 0, R(-10)), (0, .1, .02))
if name == 'briefcase':
    a = [box('red', (2.5, .85, 1.6), (0, 0, .8), r=.2, lump=.045), box('detail', (2.58, .93, .16), (0, 0, 1.02), r=.06, lump=.02)]
    a.append(tube('green', [(-.45, 0, 1.52), (-.45, 0, 1.9), (-.34, 0, 2.06), (.34, 0, 2.06), (.45, 0, 1.9), (.45, 0, 1.52)], .11))
    for x in (-.72, .72): a.append(box('pink', (.3, .16, .42), (x, -.47, .98), r=.06, vox=.016, lump=.014))
    # the job posting sticking out of the top
    p = [box('pale', (1.0, .12, 1.2), (0, 0, .6), r=.05, vox=.018, lump=.015)]
    for j, L in enumerate((.3, .12, .24)): p.append(tube('green', [(-.34, -.09, 1.02 - j * .17), (0, -.09, 1.03 - j * .17), (L, -.09, 1.02 - j * .17)], .04, vox=.012, lump=.008))
    place(p, (R(-4), R(9), 0), (.72, .22, 1.2))
    place(a + p, (0, 0, R(-17)))
if name.startswith('coils'):
    # two rolled coils to scale: before and after
    _, A, B = name.split('-'); A, B = float(A), float(B)
    def coil(col, L, y, seed):
        random.seed(seed); n = 14
        return tube(col, [(-4.5 + L * 5 * i / n, y + random.uniform(-.035, .035), .25 + random.uniform(-.01, .01)) for i in range(n + 1)], .25, lump=.05, vox=.03)
    coil('sun', A, .45, 3); coil('grape', B, -.45, 8); cam = dict(z=.3, w=10.4)

# The machine on the home page. Its moving parts are separate pictures: "robot" is the body, and
# "robot-gear", "robot-eye" and so on are laid over it by Machine.astro at the spots printed as SPOT lines.
SPOTS = {'gear': (-.3, -.86, 2.12), 'gearb': (.36, -.86, 2.15), 'eyel': (-.27, -.76, 1.27), 'eyer': (.27, -.76, 1.27), 'mouth': (0, -.76, 1.04), 'lamp': (.98, -.5, 2.93)}
def gear(col, r, teeth, at):
    pts = []
    for i in range(teeth):
        for f, q in ((-.27, .74), (-.2, 1), (.2, 1), (.27, .74)):
            t = (i + f) * 2 * math.pi / teeth; pts.append((r * q * math.cos(t), r * q * math.sin(t)))
    poly(col, pts, .13, at, (R(90), 0, 0), bev=.035, vox=.012, lump=.012)
    ball('ink', r * .3, (at[0], at[1] - .14, at[2]), (1, .5, 1), vox=.012, lump=.01)
part = name.split('-')[1] if name.startswith('robot-') else ''
if name == 'robot':
    box('tangerine', (2.5, 1.4, 2.05), (0, 0, 1.88), r=.36, lump=.05)
    box('pale', (1.76, .2, 1.04), (0, -.69, 2.12), r=.2, lump=.02)
    bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=.42, radius2=.82, depth=.72, location=(0, 0, 3.2)); finish(bpy.context.object, 'teal', lump=.04)
    cyl('ink', .66, .05, (0, 0, 3.56), bev=.02, vox=.02, lump=.01)
    cyl('pale', .16, .12, (.98, -.35, 2.93), bev=.04, vox=.014, lump=.01)
    box('teal', (.62, .5, .4), (1.4, -.05, 1.55), r=.13)
    box('plum', (3.3, 1.3, .32), (0, -.1, .62), r=.15, lump=.03)
    for i in range(7): box('sun', (.2, .1, .12), (-1.35 + i * .45, -.74, .62), r=.04, vox=.012, lump=.01)
    for x in (-.95, .95): box('plum', (.5, .7, .42), (x, -.1, .22), r=.12)
    cam = dict(z=1.86, w=4.6)
elif part:
    at = SPOTS[{'gear': 'gear', 'gearb': 'gearb', 'eye': 'eyel', 'smile': 'mouth', 'grin': 'mouth', 'lamp': 'lamp', 'lampon': 'lamp'}[part]]
    if part == 'gear': gear('grape', .37, 9, at)
    if part == 'gearb': gear('sun', .27, 8, at)
    if part == 'eye': ball('ink', .1, at, (1, .6, 1), vox=.01, lump=.006)
    if part in ('smile', 'grin'):
        w, d = (.2, .1) if part == 'smile' else (.3, .2)
        tube('ink', [(at[0] + w * math.cos(R(180 + i * 18)), at[1], at[2] + d * math.sin(R(180 + i * 18)) + d * .5) for i in range(11)], .036, vox=.01, lump=.005)
    if part.startswith('lamp'): ball('sun' if part == 'lamp' else 'teal', .17, at, vox=.014, lump=.012)
    cam = dict(x=at[0], y=at[1], z=at[2], w=.9)

# table that only catches the shadow
bpy.ops.mesh.primitive_plane_add(size=60); pl = bpy.context.object; pl.is_shadow_catcher = True; pl.hide_render = bool(part)
def area(loc, size, e, col=(1, 1, 1)):
    d = bpy.data.lights.new('a', 'AREA'); d.energy = e; d.size = size; d.color = col; o = bpy.data.objects.new('a', d); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector((0, 0, .8)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
k = 2.6 if cam['w'] > 5 else 1
area((-5 * (k * .6 + .4), -2.6, 4.6), 1.6, 620 * k, (1, .95, .87)); area((5, -5, 3), 6, 120 * k, (.85, .95, 1)); area((1.5, 5, 5), 3, 180 * k)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.8, .92, .86, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .42
cd = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cd); sc.collection.objects.link(co); sc.camera = co
flat = cam['w'] > 5
D = 13; el = R(38 if flat else 11); tgt = Vector((cam.get('x', 0), cam.get('y', 0), cam['z'])); co.location = tgt + Vector((0, -D * math.cos(el), D * math.sin(el)))
co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler(); cd.sensor_width = 36; cd.sensor_fit = 'HORIZONTAL'; cd.lens = 36 * D / cam['w']
if not flat and not name.startswith('robot'): cd.dof.use_dof = True; cd.dof.focus_distance = D - .5; cd.dof.aperture_fstop = .9
sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.device = 'CPU'
sc.render.film_transparent = True; sc.render.resolution_x = W; sc.render.resolution_y = H; sc.view_settings.view_transform = 'Standard'
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = OUT
if name == 'robot':
    from bpy_extras.object_utils import world_to_camera_view
    bpy.context.view_layer.update()
    for k_, v_ in SPOTS.items():
        p_ = world_to_camera_view(sc, co, Vector(v_)); print('SPOT', k_, round(p_.x * 100, 2), round(100 - p_.y * 100, 2))
bpy.ops.render.render(write_still=True)
