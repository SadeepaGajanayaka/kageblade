"""
KAGEBLADE — 100% Original 3D Warrior Forge for Blender 5.3+
Generates 6 completely original, smooth subdivided, PBR-textured,
humanoid-rigged .glb martial arts warriors with sculpted 5-fingered hands,
anatomical boots, distinct headgear, and layered armor/robes.
"""

import bpy
import bmesh
import math
import os
import numpy as np
from mathutils import Vector

OUT_DIR = "/Users/sadeepagajanayaka/.gemini/antigravity/scratch/kageblade/public/models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for d in (bpy.data.meshes, bpy.data.materials, bpy.data.armatures, bpy.data.actions, bpy.data.images):
        for item in list(d):
            if item.users == 0:
                d.remove(item)
    for c in list(bpy.data.collections):
        if c.name != "Collection":
            bpy.data.collections.remove(c)


def make_packed_texture(name, base_rgb, pattern="metal", size=256):
    """Generates a glTF-native packed Image texture (hammered steel, woven cloth, bamboo, leather)."""
    img = bpy.data.images.new(name=name, width=size, height=size, alpha=False)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / size
    rng = np.random.default_rng(abs(hash(name)) % (2**32))

    if pattern == "cloth":
        weave = 0.5 + 0.5 * np.sin(x * math.tau * 42) * np.sin(y * math.tau * 42)
        noise = rng.normal(0.0, 0.035, (size, size)).astype(np.float32)
        mod = 0.88 + 0.16 * weave + noise
    elif pattern == "bamboo":
        grain = 0.5 + 0.5 * np.sin(x * math.tau * 36 + np.sin(y * 12) * 0.4)
        rings = np.where((y * 6) % 1.0 < 0.06, 0.72, 1.0)
        noise = rng.normal(0.0, 0.03, (size, size)).astype(np.float32)
        mod = (0.86 + 0.22 * grain + noise) * rings
    elif pattern == "leather":
        cell = 0.5 + 0.5 * np.sin(x * 70 + np.cos(y * 55)) * np.cos(y * 68)
        noise = rng.normal(0.0, 0.045, (size, size)).astype(np.float32)
        mod = 0.85 + 0.20 * cell + noise
    else:  # brushed/hammered metal
        brush = 0.5 + 0.5 * np.sin(y * math.tau * 50 + np.sin(x * 16) * 0.6)
        noise = rng.normal(0.0, 0.03, (size, size)).astype(np.float32)
        mod = 0.90 + 0.15 * brush + noise

    rgba = np.ones((size, size, 4), dtype=np.float32)
    rgba[:, :, 0] = np.clip(base_rgb[0] * mod, 0.0, 1.0)
    rgba[:, :, 1] = np.clip(base_rgb[1] * mod, 0.0, 1.0)
    rgba[:, :, 2] = np.clip(base_rgb[2] * mod, 0.0, 1.0)
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


def make_mat(name, color, metallic=0.0, roughness=0.5, coat=0.0, pattern=None, emission=None, em_str=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    if pattern:
        img = make_packed_texture(f"Tex_{name}", color, pattern=pattern)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = em_str
    return mat


class WarriorBuilder:
    """Sculpts a 100% original anatomical warrior mesh + Mixamo-compatible humanoid rig."""

    def __init__(self, name, scale_x=1.0, scale_y=1.0, scale_z=1.0):
        self.name = name
        self.sx = scale_x
        self.sy = scale_y
        self.sz = scale_z
        self.col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(self.col)
        self.parts = []  # (obj, bone_weights_fn_or_name)

    def _s(self, x, y, z):
        return (x * self.sx, y * self.sy, z * self.sz)

    def add_obj(self, obj, mat, bone_name, subsurf=1, solidify=0.0, bevel=0.0):
        for c in list(obj.users_collection):
            c.objects.unlink(obj)
        self.col.objects.link(obj)
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        # Generate clean box/cylindrical UVs so packed procedural cloth/steel/bamboo textures render crisply!
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        uv_layer = bm.loops.layers.uv.verify()
        for f in bm.faces:
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for loop in f.loops:
                co = loop.vert.co
                if az >= ax and az >= ay:
                    loop[uv_layer].uv = (co.x * 2.5, co.y * 2.5)
                elif ax >= ay:
                    loop[uv_layer].uv = (co.y * 2.5, co.z * 2.5)
                else:
                    loop[uv_layer].uv = (co.x * 2.5, co.z * 2.5)
        bm.to_mesh(obj.data)
        bm.free()
        for p in obj.data.polygons:
            p.use_smooth = True
        if solidify > 0:
            m = obj.modifiers.new("Solidify", 'SOLIDIFY')
            m.thickness = solidify
        if bevel > 0:
            m = obj.modifiers.new("Bevel", 'BEVEL')
            m.width = bevel
            m.segments = 2
        if subsurf > 0:
            m = obj.modifiers.new("Subsurf", 'SUBSURF')
            m.levels = subsurf
            m.render_levels = subsurf
        self.parts.append((obj, bone_name))
        return obj

    def add_loft(self, name, rings, mat, bone_name, segs=22, cap_bot=True, cap_top=True, subsurf=2):
        """rings: [(z, rx, ry, y_off, x_off, pleat_amp, pleat_freq), ...]"""
        bm = bmesh.new()
        rv = []
        for r in rings:
            z, rx, ry = r[0] * self.sz, r[1] * self.sx, r[2] * self.sy
            yo = (r[3] if len(r) > 3 else 0.0) * self.sy
            xo = (r[4] if len(r) > 4 else 0.0) * self.sx
            pa = r[5] if len(r) > 5 else 0.0
            pf = r[6] if len(r) > 6 else 6
            row = []
            for i in range(segs):
                a = (i / segs) * math.tau
                pl = 1.0 + pa * math.cos(a * pf)
                row.append(bm.verts.new((xo + math.cos(a) * rx * pl, yo + math.sin(a) * ry * pl, z)))
            rv.append(row)
        for ri in range(len(rv) - 1):
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((rv[ri][i], rv[ri][ni], rv[ri + 1][ni], rv[ri + 1][i]))
        if cap_bot and rv:
            bm.faces.new(list(reversed(rv[0])))
        if cap_top and rv:
            bm.faces.new(rv[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        return self.add_obj(bpy.data.objects.new(name, mesh), mat, bone_name, subsurf=subsurf)

    def add_hloft(self, name, rings, mat, bone_name, segs=18, subsurf=2):
        """Horizontal loft along X axis (arms in T-pose): [(x, ry, rz, z_off, y_off), ...]"""
        bm = bmesh.new()
        rv = []
        for r in rings:
            x, ry, rz = r[0] * self.sx, r[1] * self.sy, r[2] * self.sz
            zo = (r[3] if len(r) > 3 else 1.44) * self.sz
            yo = (r[4] if len(r) > 4 else 0.0) * self.sy
            row = []
            for i in range(segs):
                a = (i / segs) * math.tau
                row.append(bm.verts.new((x, yo + math.cos(a) * ry, zo + math.sin(a) * rz)))
            rv.append(row)
        for ri in range(len(rv) - 1):
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((rv[ri][i], rv[ri][ni], rv[ri + 1][ni], rv[ri + 1][i]))
        bm.faces.new(list(reversed(rv[0])))
        bm.faces.new(rv[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        return self.add_obj(bpy.data.objects.new(name, mesh), mat, bone_name, subsurf=subsurf)

    def add_plate(self, name, z0, z1, r0, r1, a0, a1, mat, bone_name,
                  y_scale=0.80, thick=0.013, x_off=0.0, y_off=0.0, subsurf=1, bulge=0.008):
        """Curved beveled armor plate. Facing -Y is front (ang=0 -> -Y)."""
        bm = bmesh.new()
        us, vs = 12, 3
        grid = []
        for vi in range(vs + 1):
            vf = vi / vs
            z = (z0 + (z1 - z0) * vf) * self.sz
            r = (r0 + (r1 - r0) * vf + math.sin(vf * math.pi) * bulge)
            row = []
            for ui in range(us + 1):
                uf = ui / us
                ang = a0 + (a1 - a0) * uf
                vx = (x_off + math.sin(ang) * r) * self.sx
                vy = (y_off - math.cos(ang) * r * y_scale) * self.sy
                row.append(bm.verts.new((vx, vy, z)))
            grid.append(row)
        for vi in range(vs):
            for ui in range(us):
                bm.faces.new((grid[vi][ui], grid[vi][ui + 1], grid[vi + 1][ui + 1], grid[vi + 1][ui]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        return self.add_obj(bpy.data.objects.new(name, mesh), mat, bone_name,
                            subsurf=subsurf, solidify=thick, bevel=0.0025)

    def add_sculpted_hand(self, side, side_sign, mat_glove, mat_knuckle, bone_name):
        """Sculpted anatomical 5-fingered combat hand (palm + articulated thumb + 4 slightly curled fingers!)."""
        sx = side_sign
        z_mid = 1.44
        # Sculpted metacarpal palm
        pts = [
            (sx * 0.725, 0.036, 0.024, z_mid, 0.0),
            (sx * 0.770, 0.044, 0.022, z_mid, -0.004),
            (sx * 0.805, 0.042, 0.017, z_mid - 0.004, -0.006),
        ]
        if sx == -1:
            pts = list(reversed(pts))
        self.add_hloft(f"Palm_{side}", pts, mat_glove, bone_name, segs=14, subsurf=1)

        # Knuckle armor plate on back of hand
        bpy.ops.mesh.primitive_cube_add(size=1, location=self._s(sx * 0.775, 0.0, z_mid + 0.022))
        kp = bpy.context.active_object
        kp.name = f"Knuckle_{side}"
        kp.scale = self._s(0.056, 0.068, 0.012)
        bpy.ops.object.transform_apply(scale=True)
        self.add_obj(kp, mat_knuckle, bone_name, subsurf=1, bevel=0.003)

        # 4 sculpted slightly curled fingers (index, middle, ring, pinky)
        finger_specs = [
            (-0.028, 0.068, 0.0085),
            (-0.009, 0.076, 0.0088),
            ( 0.010, 0.070, 0.0082),
            ( 0.028, 0.056, 0.0072),
        ]
        for idx, (fy, flen, frad) in enumerate(finger_specs):
            f_pts = [
                (sx * 0.802, frad, frad, z_mid - 0.004, fy),
                (sx * (0.802 + flen * 0.52), frad * 0.88, frad * 0.88, z_mid - 0.016, fy - 0.004),
                (sx * (0.802 + flen), frad * 0.65, frad * 0.65, z_mid - 0.036, fy - 0.008),
            ]
            if sx == -1:
                f_pts = list(reversed(f_pts))
            self.add_hloft(f"Finger_{side}_{idx}", f_pts, mat_glove, bone_name, segs=8, subsurf=1)

        # Articulated opposable thumb angled forward-down for realistic weapon grip
        t_pts = [
            (sx * 0.748, 0.012, 0.012, z_mid - 0.012, -0.032),
            (sx * 0.778, 0.010, 0.010, z_mid - 0.024, -0.052),
            (sx * 0.802, 0.008, 0.008, z_mid - 0.032, -0.060),
        ]
        if sx == -1:
            t_pts = list(reversed(t_pts))
        self.add_hloft(f"Thumb_{side}", t_pts, mat_glove, bone_name, segs=8, subsurf=1)

    def add_sculpted_boot(self, side, side_sign, mat_boot, mat_trim, bone_name):
        """Sculpted anatomical martial arts combat boot with arched sole, ankle collar & armored toe guard."""
        x_hip = side_sign * 0.112
        # Vertical ankle-to-heel boot shaft
        self.add_loft(f"BootAnkle_{side}", [
            (0.028, 0.048, 0.062, 0.015, x_hip),
            (0.075, 0.048, 0.056, 0.010, x_hip),
            (0.135, 0.054, 0.060, 0.004, x_hip),
        ], mat_boot, bone_name, segs=16, subsurf=1)

        # Sculpted contoured foot vamp & arched combat sole extending along -Y (forward!)
        bm = bmesh.new()
        y_profiles = [
            ( 0.065, 0.046, 0.002, 0.088),  # heel back
            ( 0.010, 0.049, 0.000, 0.092),  # ankle base
            (-0.055, 0.044, 0.008, 0.078),  # instep arch
            (-0.125, 0.052, 0.000, 0.060),  # ball of foot
            (-0.180, 0.038, 0.006, 0.040),  # sculpted toe tip
        ]
        rv = []
        segs = 14
        for yp, w, z_bot, z_top in y_profiles:
            zc = (z_bot + z_top) * 0.5
            zh = (z_top - z_bot) * 0.5
            row = []
            for i in range(segs):
                a = (i / segs) * math.tau
                vx = (x_hip + math.cos(a) * w) * self.sx
                vz = (zc + math.sin(a) * zh) * self.sz
                if math.sin(a) < -0.2:
                    vz = max(z_bot * self.sz, vz)
                row.append(bm.verts.new((vx, yp * self.sy, vz)))
            rv.append(row)
        for ri in range(len(rv) - 1):
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((rv[ri][i], rv[ri][ni], rv[ri + 1][ni], rv[ri + 1][i]))
        bm.faces.new(list(reversed(rv[0])))
        bm.faces.new(rv[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new(f"BootFoot_{side}")
        bm.to_mesh(mesh)
        bm.free()
        self.add_obj(bpy.data.objects.new(f"BootFoot_{side}", mesh), mat_boot, bone_name, subsurf=2)

        # Armored instep strap & toe cap trim
        self.add_plate(f"BootGuard_{side}", 0.025, 0.078, 0.056, 0.052, -0.95, 0.95, mat_trim, bone_name,
                       y_scale=1.6, thick=0.008, x_off=x_hip, y_off=-0.065, subsurf=1)

    def build_base_anatomy(self, mat_cloth, mat_pants, mat_skin, mat_bracer, mat_shin, mat_boot, mat_trim,
                           pleated_hakama=True):
        """Builds clean sculpted anatomical warrior body under any custom armor/robes."""
        # Athletic V-tapered torso
        self.add_loft("Base_Torso", [
            (0.90, 0.160, 0.118, 0.0),
            (1.02, 0.146, 0.110, 0.0),
            (1.14, 0.168, 0.125, -0.005),
            (1.29, 0.212, 0.142, -0.008),
            (1.41, 0.226, 0.136, -0.004),
            (1.49, 0.175, 0.108, 0.004),
            (1.53, 0.070, 0.068, 0.008),
        ], mat_cloth, "mixamorig:Spine2", subsurf=2)

        # Pelvis
        self.add_loft("Base_Pelvis", [
            (0.84, 0.162, 0.120, 0.0),
            (0.95, 0.172, 0.128, 0.0),
            (1.03, 0.158, 0.118, 0.0),
        ], mat_pants, "mixamorig:Hips", subsurf=2)

        # Neck & Sculpted Anatomical Head
        self.add_loft("Base_Neck", [
            (1.49, 0.064, 0.062, 0.006),
            (1.56, 0.056, 0.056, 0.002),
            (1.61, 0.060, 0.060, 0.0),
        ], mat_skin, "mixamorig:Neck", subsurf=1)

        self.add_loft("Base_Head", [
            (1.565, 0.064, 0.078, -0.015),  # tapered sculpted jaw
            (1.615, 0.086, 0.102, -0.016),  # cheeks
            (1.685, 0.096, 0.114, -0.006),  # brow
            (1.745, 0.090, 0.106,  0.004),  # forehead/crown
            (1.785, 0.056, 0.066,  0.008),  # top skull
        ], mat_skin, "mixamorig:Head", subsurf=2)

        # Sculpted Athletic Arms + Bracers + 5-Fingered Hands
        for side, sgn in [("Left", 1), ("Right", -1)]:
            up_b = f"mixamorig:{side}Arm"
            lo_b = f"mixamorig:{side}ForeArm"
            h_b = f"mixamorig:{side}Hand"

            up_pts = [
                (sgn * 0.185, 0.082, 0.086, 1.445),
                (sgn * 0.275, 0.072, 0.076, 1.442),
                (sgn * 0.385, 0.062, 0.065, 1.440),
                (sgn * 0.485, 0.052, 0.054, 1.440),
            ]
            if sgn == -1:
                up_pts = list(reversed(up_pts))
            self.add_hloft(f"UpperArm_{side}", up_pts, mat_cloth, up_b, subsurf=2)

            lo_pts = [
                (sgn * 0.480, 0.054, 0.055, 1.440),
                (sgn * 0.560, 0.052, 0.054, 1.440),
                (sgn * 0.650, 0.044, 0.046, 1.440),
                (sgn * 0.725, 0.036, 0.038, 1.440),
            ]
            if sgn == -1:
                lo_pts = list(reversed(lo_pts))
            self.add_hloft(f"ForeArm_{side}", lo_pts, mat_bracer, lo_b, subsurf=2)

            # Wrist cuff ring
            bpy.ops.mesh.primitive_torus_add(
                major_radius=0.040 * self.sy, minor_radius=0.007,
                location=self._s(sgn * 0.715, 0, 1.44), rotation=(0, math.pi / 2, 0)
            )
            cuff = bpy.context.active_object
            cuff.name = f"WristCuff_{side}"
            self.add_obj(cuff, mat_trim, lo_b, subsurf=1)

            self.add_sculpted_hand(side, sgn, mat_boot, mat_trim, h_b)

        # Athletic Legs + Knee Guards + Shin Greaves + Sculpted Combat Boots
        for side, sgn in [("Left", 1), ("Right", -1)]:
            up_b = f"mixamorig:{side}UpLeg"
            lo_b = f"mixamorig:{side}Leg"
            f_b = f"mixamorig:{side}Foot"
            xh = sgn * 0.112

            if pleated_hakama:
                self.add_loft(f"Thigh_{side}", [
                    (0.50, 0.080, 0.084, 0.0, xh, 0.05, 6),
                    (0.64, 0.104, 0.108, 0.0, xh, 0.06, 6),
                    (0.78, 0.114, 0.114, 0.0, xh, 0.04, 6),
                    (0.92, 0.104, 0.104, 0.0, xh * 0.92, 0.03, 6),
                ], mat_pants, up_b, subsurf=2)
            else:
                self.add_loft(f"Thigh_{side}", [
                    (0.50, 0.072, 0.076, 0.0, xh),
                    (0.65, 0.092, 0.096, 0.0, xh),
                    (0.80, 0.104, 0.106, 0.0, xh),
                    (0.92, 0.106, 0.105, 0.0, xh * 0.94),
                ], mat_pants, up_b, subsurf=2)

            self.add_loft(f"Shin_{side}", [
                (0.11, 0.048, 0.054, 0.004, xh),
                (0.24, 0.058, 0.066, 0.008, xh),
                (0.37, 0.070, 0.078, 0.008, xh),
                (0.50, 0.068, 0.072, 0.000, xh),
            ], mat_shin, lo_b, subsurf=2)

            self.add_plate(f"KneeGuard_{side}", 0.45, 0.555, 0.076, 0.080, -0.95, 0.95, mat_trim, lo_b,
                           y_scale=1.06, thick=0.011, x_off=xh, y_off=-0.012)

            self.add_sculpted_boot(side, sgn, mat_boot, mat_trim, f_b)

    def add_eyes(self, mat_eye, z=1.675, y=-0.116):
        for sgn in (-1, 1):
            bpy.ops.mesh.primitive_cube_add(size=1, location=self._s(sgn * 0.034, y, z))
            eye = bpy.context.active_object
            eye.name = f"Eye_{sgn}"
            eye.scale = self._s(0.028, 0.014, 0.009)
            eye.rotation_euler = (0, sgn * math.radians(-12), sgn * math.radians(16))
            bpy.ops.object.transform_apply(scale=True, rotation=True)
            self.add_obj(eye, mat_eye, "mixamorig:Head", subsurf=0)

    def add_sode_pauldrons(self, mat_main, mat_trim, tiers=3):
        for side, sgn in [("Left", 1), ("Right", -1)]:
            bname = f"mixamorig:{side}Arm"
            for tier in range(tiers):
                bm = bmesh.new()
                x0 = sgn * (0.19 + tier * 0.058) * self.sx
                x1 = sgn * (0.262 + tier * 0.058) * self.sx
                r0, r1 = [], []
                for ui in range(10):
                    a = -1.25 + (ui / 9) * 2.5
                    r = (0.104 - tier * 0.007)
                    vy = math.sin(a) * r * 1.05 * self.sy
                    vz = (1.448 + math.cos(a) * r * 0.90 + 0.012) * self.sz
                    r0.append(bm.verts.new((x0, vy, vz)))
                    r1.append(bm.verts.new((x1, vy * 0.96, vz - 0.012 * self.sz)))
                for ui in range(9):
                    if sgn == 1:
                        bm.faces.new((r0[ui], r0[ui + 1], r1[ui + 1], r1[ui]))
                    else:
                        bm.faces.new((r0[ui], r1[ui], r1[ui + 1], r0[ui + 1]))
                bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
                ms = bpy.data.meshes.new(f"Sode_{side}_{tier}")
                bm.to_mesh(ms)
                bm.free()
                self.add_obj(bpy.data.objects.new(f"Sode_{side}_{tier}", ms),
                             mat_main if tier < tiers - 1 else mat_trim, bname, subsurf=1, solidify=0.011, bevel=0.002)

    def finalize_and_export(self, glb_filename):
        # 1. Build clean Mixamo-compatible humanoid Armature
        arm_data = bpy.data.armatures.new(f"{self.name}_ArmData")
        arm_obj = bpy.data.objects.new(f"{self.name}_Armature", arm_data)
        self.col.objects.link(arm_obj)
        bpy.context.view_layer.objects.active = arm_obj
        bpy.ops.object.mode_set(mode='EDIT')
        eb = arm_data.edit_bones

        def bone(bname, h, t, parent=None, connect=False):
            b = eb.new(bname)
            b.head = Vector(self._s(*h))
            b.tail = Vector(self._s(*t))
            if parent:
                b.parent = eb[parent]
                b.use_connect = connect

        bone("mixamorig:Hips", (0, 0, 0.95), (0, 0, 1.07))
        bone("mixamorig:Spine", (0, 0, 1.07), (0, 0, 1.24), "mixamorig:Hips", True)
        bone("mixamorig:Spine2", (0, 0, 1.24), (0, 0, 1.49), "mixamorig:Spine", True)
        bone("mixamorig:Neck", (0, 0, 1.49), (0, 0, 1.59), "mixamorig:Spine2", True)
        bone("mixamorig:Head", (0, 0, 1.59), (0, 0, 1.82), "mixamorig:Neck", True)

        bone("mixamorig:LeftShoulder", (0.04, 0, 1.44), (0.195, 0, 1.44), "mixamorig:Spine2", False)
        bone("mixamorig:LeftArm", (0.195, 0, 1.44), (0.485, 0, 1.44), "mixamorig:LeftShoulder", True)
        bone("mixamorig:LeftForeArm", (0.485, 0, 1.44), (0.725, 0, 1.44), "mixamorig:LeftArm", True)
        bone("mixamorig:LeftHand", (0.725, 0, 1.44), (0.855, 0, 1.44), "mixamorig:LeftForeArm", True)

        bone("mixamorig:RightShoulder", (-0.04, 0, 1.44), (-0.195, 0, 1.44), "mixamorig:Spine2", False)
        bone("mixamorig:RightArm", (-0.195, 0, 1.44), (-0.485, 0, 1.44), "mixamorig:RightShoulder", True)
        bone("mixamorig:RightForeArm", (-0.485, 0, 1.44), (-0.725, 0, 1.44), "mixamorig:RightArm", True)
        bone("mixamorig:RightHand", (-0.725, 0, 1.44), (-0.855, 0, 1.44), "mixamorig:RightForeArm", True)

        bone("mixamorig:LeftUpLeg", (0.112, 0, 0.93), (0.112, 0, 0.50), "mixamorig:Hips", False)
        bone("mixamorig:LeftLeg", (0.112, 0, 0.50), (0.112, 0, 0.08), "mixamorig:LeftUpLeg", True)
        bone("mixamorig:LeftFoot", (0.112, 0, 0.08), (0.112, -0.16, 0.02), "mixamorig:LeftLeg", True)

        bone("mixamorig:RightUpLeg", (-0.112, 0, 0.93), (-0.112, 0, 0.50), "mixamorig:Hips", False)
        bone("mixamorig:RightLeg", (-0.112, 0, 0.50), (-0.112, 0, 0.08), "mixamorig:RightUpLeg", True)
        bone("mixamorig:RightFoot", (-0.112, 0, 0.08), (-0.112, -0.16, 0.02), "mixamorig:RightLeg", True)
        bpy.ops.object.mode_set(mode='OBJECT')

        # 2. Apply modifiers, assign vertex weights, and join cleanly into 1 SkinnedMesh
        joined = []
        for obj, bname in self.parts:
            bpy.ops.object.select_all(action='DESELECT')
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            for mod in list(obj.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)
            vg = obj.vertex_groups.new(name=bname)
            vg.add([v.index for v in obj.data.vertices], 1.0, 'REPLACE')
            joined.append(obj)

        bpy.ops.object.select_all(action='DESELECT')
        for o in joined:
            o.select_set(True)
        bpy.context.view_layer.objects.active = joined[0]
        bpy.ops.object.join()
        mesh_obj = bpy.context.active_object
        mesh_obj.name = f"{self.name}_Mesh"

        mesh_obj.parent = arm_obj
        arm_mod = mesh_obj.modifiers.new("Armature", 'ARMATURE')
        arm_mod.object = arm_obj

        # 3. Export clean .glb directly into KAGEBLADE public/models/
        bpy.ops.object.select_all(action='DESELECT')
        arm_obj.select_set(True)
        mesh_obj.select_set(True)
        bpy.context.view_layer.objects.active = arm_obj

        out_path = os.path.join(OUT_DIR, glb_filename)
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format='GLB',
            use_selection=True,
            export_yup=True,
            export_apply=False,
            export_animations=False,
            export_skins=True,
            export_materials='EXPORT'
        )
        return arm_obj, mesh_obj, out_path


# ==================== 1. KURO — IRON SHOGUN SAMURAI ====================
def build_kuro():
    w = WarriorBuilder("KuroShogun", 1.02, 1.02, 1.01)
    steel = make_mat("Kuro_Steel", (0.10, 0.12, 0.17), metallic=0.88, roughness=0.25, coat=0.5, pattern="metal")
    gold = make_mat("Kuro_Gold", (0.85, 0.64, 0.24), metallic=0.95, roughness=0.22, coat=0.25, pattern="metal")
    crimson = make_mat("Kuro_Crimson", (0.34, 0.03, 0.05), metallic=0.05, roughness=0.60, pattern="cloth")
    indigo = make_mat("Kuro_Indigo", (0.07, 0.09, 0.15), metallic=0.05, roughness=0.72, pattern="cloth")
    leather = make_mat("Kuro_Leather", (0.14, 0.09, 0.07), metallic=0.08, roughness=0.50, pattern="leather")
    skin = make_mat("Kuro_Skin", (0.64, 0.46, 0.36), roughness=0.56)
    eye = make_mat("Kuro_Eye", (0.2, 0.85, 1.0), emission=(0.2, 0.88, 1.0), em_str=4.5)

    w.build_base_anatomy(indigo, indigo, skin, steel, steel, leather, gold, pleated_hakama=True)
    w.add_eyes(eye)
    w.add_sode_pauldrons(steel, gold, tiers=3)

    # 5-Tier Lamellar Samurai Do Cuirass + Crimson Odoshi Lacing + Gold Clan Mon
    for i in range(5):
        zb = 1.07 + i * 0.068
        zt = zb + 0.074
        rb = 0.175 + i * 0.013
        w.add_plate(f"DoF_{i}", zb, zt, rb, rb + 0.010, -1.38, 1.38, steel, "mixamorig:Spine2", thick=0.015)
        w.add_plate(f"DoB_{i}", zb, zt, rb, rb + 0.010, math.pi - 1.32, math.pi + 1.32, steel, "mixamorig:Spine2", thick=0.015)
        w.add_plate(f"DoL_{i}", zb + 0.008, zb + 0.022, rb + 0.010, rb + 0.011, -1.24, 1.24, crimson, "mixamorig:Spine2", thick=0.006, subsurf=0)

    w.add_plate("DoCollar", 1.445, 1.472, 0.215, 0.200, -1.15, 1.15, gold, "mixamorig:Spine2", thick=0.012)
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.044, depth=0.016, location=w._s(0, -0.192, 1.34), rotation=(math.radians(80), 0, 0))
    w.add_obj(bpy.context.active_object, gold, "mixamorig:Spine2", subsurf=1, bevel=0.003)

    # Crimson Obi + Gold Knot + 6 Kusazuri Hip Tassets
    w.add_loft("Obi", [(0.96, 0.184, 0.145), (1.01, 0.194, 0.152), (1.07, 0.186, 0.146)], crimson, "mixamorig:Hips", subsurf=2)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.048, location=w._s(0, -0.156, 1.01))
    k = bpy.context.active_object
    k.scale = (1.35, 0.6, 0.95)
    bpy.ops.object.transform_apply(scale=True)
    w.add_obj(k, gold, "mixamorig:Hips", subsurf=1)

    for tn, ang, bn in [("FL", 0.36, "mixamorig:LeftUpLeg"), ("FR", -0.36, "mixamorig:RightUpLeg"),
                        ("SL", 1.38, "mixamorig:LeftUpLeg"), ("SR", -1.38, "mixamorig:RightUpLeg"),
                        ("BL", 2.55, "mixamorig:Hips"), ("BR", -2.55, "mixamorig:Hips")]:
        for t in range(3):
            zt = 0.97 - t * 0.082
            rt = 0.192 + t * 0.018
            w.add_plate(f"Kus_{tn}_{t}", zt - 0.088, zt, rt + 0.016, rt, ang - 0.35, ang + 0.35, steel, bn, y_scale=0.84, thick=0.012)
            if t == 2:
                w.add_plate(f"KusG_{tn}", zt - 0.088, zt - 0.070, rt + 0.020, rt + 0.019, ang - 0.36, ang + 0.36, gold, bn, y_scale=0.85, thick=0.009, subsurf=0)

    # Dark Head Wrap + Iron Oni Menpo Half-Mask + Ribbed Horned Kabuto Helmet
    w.add_loft("HeadWrap", [(1.53, 0.074, 0.080, 0.004), (1.65, 0.100, 0.112, 0.008), (1.76, 0.094, 0.104, 0.010)], indigo, "mixamorig:Head", subsurf=2)
    w.add_plate("Menpo", 1.568, 1.655, 0.090, 0.110, -1.05, 1.05, steel, "mixamorig:Head", y_scale=1.08, thick=0.011, y_off=-0.012)
    w.add_plate("MenpoGold", 1.565, 1.582, 0.094, 0.097, -0.95, 0.95, gold, "mixamorig:Head", y_scale=1.09, thick=0.008, y_off=-0.014, subsurf=0)

    w.add_loft("KabutoDome", [(1.695, 0.125, 0.136, 0.004, 0, 0.02, 12), (1.75, 0.130, 0.142, 0.005, 0, 0.02, 12),
                              (1.81, 0.108, 0.118, 0.006, 0, 0.02, 12), (1.855, 0.056, 0.062, 0.006), (1.872, 0.016, 0.018, 0.006)],
               steel, "mixamorig:Head", cap_bot=False, subsurf=2)
    w.add_plate("Visor", 1.68, 1.718, 0.148, 0.126, -1.08, 1.08, steel, "mixamorig:Head", y_scale=1.12, thick=0.010, y_off=-0.008)
    w.add_plate("VisorG", 1.676, 1.690, 0.152, 0.148, -1.08, 1.08, gold, "mixamorig:Head", y_scale=1.13, thick=0.008, y_off=-0.010, subsurf=0)
    for t in range(3):
        zt = 1.70 - t * 0.038
        rt = 0.132 + t * 0.020
        w.add_plate(f"Shik_{t}", zt - 0.044, zt, rt + 0.018, rt, 1.12, math.tau - 1.12, steel, "mixamorig:Head", y_scale=1.06, thick=0.010, y_off=0.006)

    # Golden Kuwagata Horns
    for sgn in (-1, 1):
        bm = bmesh.new()
        prev = None
        for i in range(15):
            t = i / 14
            hx = sgn * (0.016 + math.sin(t * math.pi * 0.68) * 0.20 + t * 0.04) * w.sx
            hy = (-0.148 - t * 0.024 + math.sin(t * math.pi) * 0.016) * w.sy
            hz = (1.735 + t * 0.245 - (1 - t) ** 2 * 0.025) * w.sz
            wd = 0.021 * (1 - t * 0.85) + 0.002
            th = 0.007 * (1 - t * 0.7) + 0.0015
            ring = [bm.verts.new((hx, hy - th, hz - wd)), bm.verts.new((hx, hy + th, hz - wd)),
                    bm.verts.new((hx, hy + th, hz + wd)), bm.verts.new((hx, hy - th, hz + wd))]
            if prev:
                for k_i in range(4):
                    nk = (k_i + 1) % 4
                    bm.faces.new((prev[k_i], prev[nk], ring[nk], ring[k_i]))
            prev = ring
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mh = bpy.data.meshes.new(f"Horn_{sgn}")
        bm.to_mesh(mh); bm.free()
        w.add_obj(bpy.data.objects.new(f"Horn_{sgn}", mh), gold, "mixamorig:Head", subsurf=1)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.024, location=w._s(0, -0.156, 1.735))
    cg = bpy.context.active_object
    cg.scale = (1.0, 0.55, 1.25)
    bpy.ops.object.transform_apply(scale=True)
    w.add_obj(cg, crimson, "mixamorig:Head", subsurf=1)

    return w.finalize_and_export("KuroShogun.glb")


# ==================== 2. AKANE — AZURE KASA RONIN ====================
def build_akane():
    w = WarriorBuilder("AkaneKasa", 0.93, 0.94, 0.97)
    azure = make_mat("Akane_Azure", (0.08, 0.26, 0.46), metallic=0.35, roughness=0.38, coat=0.35, pattern="cloth")
    navy = make_mat("Akane_Navy", (0.05, 0.11, 0.22), metallic=0.12, roughness=0.62, pattern="cloth")
    gold = make_mat("Akane_Gold", (0.88, 0.68, 0.26), metallic=0.95, roughness=0.22, coat=0.25, pattern="metal")
    amber = make_mat("Akane_Amber", (0.64, 0.34, 0.08), metallic=0.06, roughness=0.55, pattern="cloth")
    kasa_mat = make_mat("Akane_Bamboo", (0.34, 0.26, 0.14), metallic=0.06, roughness=0.64, pattern="bamboo")
    leather = make_mat("Akane_Leather", (0.18, 0.11, 0.08), metallic=0.08, roughness=0.48, pattern="leather")
    skin = make_mat("Akane_Skin", (0.72, 0.55, 0.44), roughness=0.52)
    cyan = make_mat("Akane_Cyan", (0.14, 0.92, 1.0), emission=(0.14, 0.92, 1.0), em_str=4.2)

    w.build_base_anatomy(navy, navy, skin, azure, azure, leather, gold, pleated_hakama=False)
    w.add_eyes(cyan)
    w.add_sode_pauldrons(azure, gold, tiers=2)

    # Layered Dynasty Azure Tunic Chestplate + Gold V-Trim + Glowing Cyan Jade Brooch
    w.add_plate("DynChest", 1.07, 1.45, 0.172, 0.215, -1.45, 1.45, azure, "mixamorig:Spine2", thick=0.015)
    w.add_plate("DynBack", 1.07, 1.45, 0.172, 0.212, math.pi - 1.38, math.pi + 1.38, azure, "mixamorig:Spine2", thick=0.015)
    w.add_plate("DynCollar", 1.43, 1.468, 0.218, 0.195, -1.25, 1.25, gold, "mixamorig:Spine2", thick=0.012)
    w.add_plate("DynBeltTrim", 1.20, 1.228, 0.196, 0.198, -1.35, 1.35, gold, "mixamorig:Spine2", thick=0.009, subsurf=0)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.032, location=w._s(0, -0.176, 1.36))
    gem = bpy.context.active_object
    gem.scale = (1.0, 0.42, 1.25)
    bpy.ops.object.transform_apply(scale=True)
    w.add_obj(gem, cyan, "mixamorig:Spine2", subsurf=1)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.036, minor_radius=0.007, location=w._s(0, -0.174, 1.36), rotation=(math.pi / 2, 0, 0))
    w.add_obj(bpy.context.active_object, gold, "mixamorig:Spine2", subsurf=1)

    # Amber Martial Sash + Flowing Split Dynasty Coat-Tails
    w.add_loft("AmberSash", [(0.97, 0.178, 0.138), (1.02, 0.188, 0.146), (1.07, 0.180, 0.140)], amber, "mixamorig:Hips", subsurf=2)
    bpy.ops.mesh.primitive_cube_add(size=1, location=w._s(0, -0.152, 1.02))
    bk = bpy.context.active_object
    bk.scale = (0.068, 0.025, 0.056)
    bpy.ops.object.transform_apply(scale=True)
    w.add_obj(bk, gold, "mixamorig:Hips", subsurf=1, bevel=0.004)

    for pn, ang, bn, sp in [("SL", 1.42, "mixamorig:LeftUpLeg", 0.42), ("SR", -1.42, "mixamorig:RightUpLeg", 0.42),
                            ("FL", 0.45, "mixamorig:LeftUpLeg", 0.34), ("FR", -0.45, "mixamorig:RightUpLeg", 0.34),
                            ("BK", math.pi, "mixamorig:Hips", 0.72)]:
        zb = 0.52 if pn == "BK" else 0.62
        w.add_plate(f"Coat_{pn}", zb, 0.99, 0.245, 0.178, ang - sp, ang + sp, azure, bn, y_scale=0.84, thick=0.010)
        w.add_plate(f"CoatG_{pn}", zb, zb + 0.022, 0.250, 0.244, ang - sp - 0.02, ang + sp + 0.02, gold, bn, y_scale=0.85, thick=0.008, subsurf=0)

    # Lower Face Scarf + Wide Sweeping Woven Bamboo Kasa Ronin Hat + High Ponytail behind!
    w.add_plate("FaceScarf", 1.56, 1.655, 0.095, 0.104, -1.4, 1.4, navy, "mixamorig:Head", y_scale=1.06, thick=0.009, y_off=-0.01)
    w.add_loft("KasaHat", [
        (1.69, 0.45, 0.45, 0.0, 0.0, 0.015, 18),
        (1.73, 0.36, 0.36, 0.0, 0.0, 0.015, 18),
        (1.78, 0.25, 0.25, 0.0, 0.0, 0.015, 18),
        (1.84, 0.135, 0.135, 0.0, 0.0, 0.01, 18),
        (1.89, 0.045, 0.045, 0.0),
        (1.91, 0.012, 0.012, 0.0)
    ], kasa_mat, "mixamorig:Head", segs=36, cap_bot=False, subsurf=1)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.45 * w.sx, minor_radius=0.011, location=w._s(0, 0, 1.69))
    w.add_obj(bpy.context.active_object, gold, "mixamorig:Head", subsurf=1)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.14 * w.sx, minor_radius=0.010, location=w._s(0, 0, 1.84))
    w.add_obj(bpy.context.active_object, gold, "mixamorig:Head", subsurf=1)

    return w.finalize_and_export("AkaneKasa.glb")


# ==================== 3. KAGE — MIDNIGHT SHADOW SHINOBI ====================
def build_kage():
    w = WarriorBuilder("KageShinobi", 0.94, 0.94, 0.98)
    obsidian = make_mat("Kage_Obsidian", (0.045, 0.052, 0.075), metallic=0.12, roughness=0.68, pattern="cloth")
    steel = make_mat("Kage_Steel", (0.16, 0.19, 0.26), metallic=0.90, roughness=0.22, coat=0.4, pattern="metal")
    violet = make_mat("Kage_Violet", (0.34, 0.12, 0.62), metallic=0.15, roughness=0.48, pattern="cloth")
    teal = make_mat("Kage_Teal", (0.10, 0.85, 0.78), emission=(0.10, 0.88, 0.80), em_str=4.5)
    leather = make_mat("Kage_Leather", (0.10, 0.08, 0.09), metallic=0.10, roughness=0.46, pattern="leather")
    skin = make_mat("Kage_Skin", (0.62, 0.45, 0.36), roughness=0.55)

    w.build_base_anatomy(obsidian, obsidian, skin, leather, leather, leather, steel, pleated_hakama=False)
    w.add_eyes(teal)

    # Asymmetric Sleek Shinobi Left Shoulder Guard ONLY (iconic ninja silhouette!)
    bm = bmesh.new()
    x0, x1 = 0.19 * w.sx, 0.285 * w.sx
    r0, r1 = [], []
    for ui in range(10):
        a = -1.2 + (ui / 9) * 2.4
        r = 0.105
        vy = math.sin(a) * r * w.sy
        vz = (1.45 + math.cos(a) * r * 0.88 + 0.012) * w.sz
        r0.append(bm.verts.new((x0, vy, vz)))
        r1.append(bm.verts.new((x1, vy * 0.94, vz - 0.018 * w.sz)))
    for ui in range(9):
        bm.faces.new((r0[ui], r0[ui + 1], r1[ui + 1], r1[ui]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ms = bpy.data.meshes.new("NinjaPauldron")
    bm.to_mesh(ms); bm.free()
    w.add_obj(bpy.data.objects.new("NinjaPauldron", ms), steel, "mixamorig:LeftArm", subsurf=1, solidify=0.012, bevel=0.002)

    # Crossed Tactical Shinobi Chest Harness + Violet Sash & Flowing Collar Scarf!
    w.add_plate("NinjaVest", 1.10, 1.44, 0.168, 0.206, -1.45, 1.45, obsidian, "mixamorig:Spine2", thick=0.013)
    w.add_plate("NinjaPlate", 1.24, 1.42, 0.200, 0.214, -0.78, 0.78, steel, "mixamorig:Spine2", thick=0.014)
    w.add_plate("NinjaGlowBar", 1.32, 1.34, 0.218, 0.218, -0.42, 0.42, teal, "mixamorig:Spine2", thick=0.006, subsurf=0)

    # Thick Sculpted Violet Neck Scarf + Flowing Twin Scarf Tails down back
    bpy.ops.mesh.primitive_torus_add(major_radius=0.115 * w.sx, minor_radius=0.036, location=w._s(0, 0.0, 1.505))
    w.add_obj(bpy.context.active_object, violet, "mixamorig:Spine2", subsurf=2)
    for sgn in (-1, 1):
        w.add_plate(f"ScarfTail_{sgn}", 0.96, 1.48, 0.22, 0.13, math.pi + sgn * 0.14 - 0.11, math.pi + sgn * 0.14 + 0.11,
                    violet, "mixamorig:Spine2", y_scale=1.15, thick=0.008)

    # Violet Waist Sash + Kunai Holster Belt
    w.add_loft("NinjaObi", [(0.97, 0.174, 0.135), (1.02, 0.184, 0.142), (1.07, 0.176, 0.136)], violet, "mixamorig:Hips", subsurf=2)
    for pn, ang, bn in [("FL", 0.38, "mixamorig:LeftUpLeg"), ("FR", -0.38, "mixamorig:RightUpLeg")]:
        w.add_plate(f"Tabard_{pn}", 0.65, 0.98, 0.215, 0.175, ang - 0.28, ang + 0.28, obsidian, bn, thick=0.009)
        w.add_plate(f"TabardTrim_{pn}", 0.65, 0.672, 0.220, 0.216, ang - 0.29, ang + 0.29, violet, bn, thick=0.007, subsurf=0)

    # Wrapped Shinobi Hood + Armored Forehead Hachigane Headband + Glowing Seal
    w.add_loft("NinjaHood", [
        (1.52, 0.075, 0.082, 0.004),
        (1.62, 0.102, 0.115, 0.002),
        (1.71, 0.108, 0.122, 0.005),
        (1.78, 0.092, 0.104, 0.010),
        (1.815, 0.048, 0.056, 0.014)
    ], obsidian, "mixamorig:Head", subsurf=2)
    w.add_plate("NinjaMask", 1.56, 1.655, 0.098, 0.108, -1.35, 1.35, obsidian, "mixamorig:Head", y_scale=1.08, thick=0.010, y_off=-0.012)
    w.add_plate("Hachigane", 1.705, 1.748, 0.116, 0.114, -1.15, 1.15, steel, "mixamorig:Head", y_scale=1.10, thick=0.010, y_off=-0.005)
    bpy.ops.mesh.primitive_cube_add(size=1, location=w._s(0, -0.128, 1.726))
    seal = bpy.context.active_object
    seal.scale = (0.045, 0.012, 0.018)
    bpy.ops.object.transform_apply(scale=True)
    w.add_obj(seal, teal, "mixamorig:Head", subsurf=0)

    return w.finalize_and_export("KageShinobi.glb")


# ==================== 4. RAIJIN — STORM ONI BERSERKER ====================
def build_raijin():
    w = WarriorBuilder("RaijinOni", 1.10, 1.08, 1.05)
    charcoal = make_mat("Raijin_Charcoal", (0.08, 0.07, 0.08), metallic=0.82, roughness=0.32, coat=0.3, pattern="metal")
    bronze = make_mat("Raijin_Bronze", (0.64, 0.40, 0.18), metallic=0.92, roughness=0.28, coat=0.2, pattern="metal")
    crimson = make_mat("Raijin_Crimson", (0.48, 0.04, 0.04), metallic=0.10, roughness=0.52, pattern="cloth")
    ivory = make_mat("Raijin_Horn", (0.86, 0.80, 0.68), metallic=0.05, roughness=0.40)
    leather = make_mat("Raijin_Leather", (0.14, 0.08, 0.06), metallic=0.08, roughness=0.52, pattern="leather")
    skin = make_mat("Raijin_Skin", (0.56, 0.38, 0.30), roughness=0.58)
    amber_eye = make_mat("Raijin_Eye", (1.0, 0.62, 0.08), emission=(1.0, 0.65, 0.08), em_str=5.5)

    w.build_base_anatomy(charcoal, leather, skin, bronze, charcoal, leather, bronze, pleated_hakama=True)
    w.add_eyes(amber_eye, z=1.672, y=-0.138)
    w.add_sode_pauldrons(charcoal, bronze, tiers=3)

    # Massive Demon Chest Armor + Crimson Cord Wrap + Bronze Oni Medallion
    for i in range(4):
        zb = 1.10 + i * 0.082
        rb = 0.185 + i * 0.014
        w.add_plate(f"OniDoF_{i}", zb, zb + 0.088, rb, rb + 0.012, -1.42, 1.42, charcoal, "mixamorig:Spine2", thick=0.018)
        w.add_plate(f"OniDoB_{i}", zb, zb + 0.088, rb, rb + 0.012, math.pi - 1.35, math.pi + 1.35, charcoal, "mixamorig:Spine2", thick=0.018)
    w.add_plate("OniTrim", 1.42, 1.46, 0.228, 0.210, -1.25, 1.25, bronze, "mixamorig:Spine2", thick=0.015)

    # Heavy Crimson Battle Rope Sash & Jagged Armored Skirt
    w.add_loft("OniSash", [(0.95, 0.194, 0.155), (1.02, 0.210, 0.165), (1.09, 0.196, 0.155)], crimson, "mixamorig:Hips", subsurf=2)
    for tn, ang, bn in [("FL", 0.42, "mixamorig:LeftUpLeg"), ("FR", -0.42, "mixamorig:RightUpLeg"),
                        ("SL", 1.42, "mixamorig:LeftUpLeg"), ("SR", -1.42, "mixamorig:RightUpLeg"),
                        ("BK", math.pi, "mixamorig:Hips")]:
        sp = 0.68 if tn == "BK" else 0.36
        w.add_plate(f"OniSkirt_{tn}", 0.62, 0.98, 0.245, 0.198, ang - sp, ang + sp, crimson, bn, thick=0.013)
        w.add_plate(f"OniSkirtB_{tn}", 0.62, 0.65, 0.252, 0.246, ang - sp, ang + sp, bronze, bn, thick=0.011, subsurf=0)

    # Fierce Crimson Sculpted Oni Demon Mask + Twin Curved Ivory Demon Horns + Wild Dark Mane!
    w.add_loft("OniHeadHood", [(1.54, 0.078, 0.085, 0.005), (1.68, 0.112, 0.125, 0.010), (1.79, 0.105, 0.115, 0.014)],
               charcoal, "mixamorig:Head", subsurf=2)
    w.add_plate("OniDemonMask", 1.565, 1.745, 0.106, 0.118, -1.25, 1.25, crimson, "mixamorig:Head", y_scale=1.10, thick=0.014, y_off=-0.014)
    w.add_plate("OniBrow", 1.695, 1.730, 0.126, 0.120, -1.05, 1.05, bronze, "mixamorig:Head", y_scale=1.14, thick=0.012, y_off=-0.016)
    for sgn in (-1, 1):
        # Twin Curved Demon Horns rising from forehead!
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.028, radius2=0.003, depth=0.22,
                                        location=w._s(sgn * 0.068, -0.105, 1.825),
                                        rotation=(math.radians(24), sgn * math.radians(-28), 0))
        w.add_obj(bpy.context.active_object, ivory, "mixamorig:Head", subsurf=1)
        # Ivory Oni Fangs
        bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=0.011, radius2=0.002, depth=0.036,
                                        location=w._s(sgn * 0.036, -0.132, 1.615),
                                        rotation=(math.radians(15), sgn * math.radians(-12), 0))
        w.add_obj(bpy.context.active_object, ivory, "mixamorig:Head", subsurf=1)

    return w.finalize_and_export("RaijinOni.glb")


# ==================== 5. KENSHIN — GOLDEN TEMPLE MONK ====================
def build_kenshin():
    w = WarriorBuilder("KenshinMonk", 0.99, 0.99, 1.00)
    saffron = make_mat("Monk_Saffron", (0.76, 0.44, 0.06), metallic=0.06, roughness=0.62, pattern="cloth")
    ivory = make_mat("Monk_Ivory", (0.78, 0.75, 0.68), metallic=0.04, roughness=0.70, pattern="cloth")
    gold = make_mat("Monk_Gold", (0.90, 0.72, 0.24), metallic=0.94, roughness=0.20, coat=0.3, pattern="metal")
    wood = make_mat("Monk_BeadWood", (0.24, 0.11, 0.05), metallic=0.10, roughness=0.36, coat=0.4, pattern="leather")
    leather = make_mat("Monk_Wrap", (0.20, 0.14, 0.09), metallic=0.05, roughness=0.58, pattern="leather")
    skin = make_mat("Monk_Skin", (0.68, 0.49, 0.37), roughness=0.54)
    aura = make_mat("Monk_GoldGlow", (1.0, 0.85, 0.30), emission=(1.0, 0.85, 0.30), em_str=4.5)

    w.build_base_anatomy(ivory, ivory, skin, leather, leather, leather, gold, pleated_hakama=True)
    w.add_eyes(aura)

    # Asymmetric Saffron Monk Kesa Robe draped across torso + Ornate Shoulder Clasp
    w.add_plate("KesaFront", 1.06, 1.46, 0.178, 0.222, -1.48, 1.48, saffron, "mixamorig:Spine2", thick=0.015)
    w.add_plate("KesaBack", 1.06, 1.46, 0.178, 0.218, math.pi - 1.42, math.pi + 1.42, saffron, "mixamorig:Spine2", thick=0.015)
    w.add_plate("KesaGoldBorder", 1.43, 1.465, 0.224, 0.205, -1.35, 1.35, gold, "mixamorig:Spine2", thick=0.011)

    # Iconic Giant Monk Prayer Beads (Juzu) Necklace across Chest!
    num_beads = 16
    for i in range(num_beads):
        a = (i / num_beads) * math.tau
        bx = math.sin(a) * 0.185
        by = -math.cos(a) * 0.165 - 0.01
        bz = 1.45 - (1.0 + math.cos(a)) * 0.135
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.030, location=w._s(bx, by, bz))
        w.add_obj(bpy.context.active_object, gold if i % 4 == 0 else wood, "mixamorig:Spine2", subsurf=1)

    # Saffron Waist Robe Sash + Flowing Monk Tabard
    w.add_loft("MonkObi", [(0.96, 0.182, 0.144), (1.02, 0.192, 0.150), (1.07, 0.184, 0.145)], saffron, "mixamorig:Hips", subsurf=2)
    w.add_plate("MonkTabardF", 0.56, 0.99, 0.21, 0.175, -0.42, 0.42, saffron, "mixamorig:Hips", thick=0.010)
    w.add_plate("MonkTabardFG", 0.56, 0.585, 0.214, 0.210, -0.44, 0.44, gold, "mixamorig:Hips", thick=0.008, subsurf=0)
    w.add_plate("MonkTabardB", 0.56, 0.99, 0.21, 0.175, math.pi - 0.45, math.pi + 0.45, saffron, "mixamorig:Hips", thick=0.010)

    # Golden Warrior Monk Headband + Luminous Forehead Jewel
    w.add_plate("MonkHeadband", 1.71, 1.745, 0.108, 0.105, -2.9, 2.9, gold, "mixamorig:Head", y_scale=1.12, thick=0.009)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.016, location=w._s(0, -0.118, 1.725))
    w.add_obj(bpy.context.active_object, aura, "mixamorig:Head", subsurf=1)

    return w.finalize_and_export("KenshinMonk.glb")


# ==================== 6. YUKI — FROST KITSUNE ASSASSIN ====================
def build_yuki():
    w = WarriorBuilder("YukiKitsune", 0.91, 0.92, 0.96)
    snow = make_mat("Yuki_SnowSilk", (0.86, 0.90, 0.95), metallic=0.08, roughness=0.46, coat=0.2, pattern="cloth")
    crimson = make_mat("Yuki_Crimson", (0.62, 0.06, 0.12), metallic=0.08, roughness=0.50, pattern="cloth")
    ice = make_mat("Yuki_IceSteel", (0.55, 0.78, 0.92), metallic=0.88, roughness=0.18, coat=0.45, pattern="metal")
    navy = make_mat("Yuki_DeepBlue", (0.07, 0.11, 0.20), metallic=0.10, roughness=0.60, pattern="cloth")
    frost_glow = make_mat("Yuki_FrostGlow", (0.32, 0.92, 1.0), emission=(0.32, 0.92, 1.0), em_str=4.5)
    skin = make_mat("Yuki_Skin", (0.76, 0.62, 0.54), roughness=0.50)

    w.build_base_anatomy(navy, navy, skin, snow, ice, navy, ice, pleated_hakama=False)
    w.add_eyes(frost_glow, z=1.676, y=-0.138)
    w.add_sode_pauldrons(snow, ice, tiers=2)

    # White Shrine-Assassin Layered Coat + High Upturned Collar + Crimson Trim
    w.add_plate("YukiCoatF", 1.06, 1.45, 0.172, 0.212, -1.48, 1.48, snow, "mixamorig:Spine2", thick=0.014)
    w.add_plate("YukiCoatB", 1.06, 1.45, 0.172, 0.210, math.pi - 1.42, math.pi + 1.42, snow, "mixamorig:Spine2", thick=0.014)
    w.add_plate("YukiHighCollar", 1.44, 1.56, 0.180, 0.205, 0.75, math.tau - 0.75, crimson, "mixamorig:Spine2", thick=0.012)
    w.add_plate("YukiBeltGlow", 1.24, 1.26, 0.195, 0.198, -1.25, 1.25, frost_glow, "mixamorig:Spine2", thick=0.007, subsurf=0)

    # Crimson Obi + Flowing White & Crimson Split Assassin Skirt
    w.add_loft("YukiObi", [(0.97, 0.178, 0.138), (1.02, 0.188, 0.146), (1.07, 0.180, 0.140)], crimson, "mixamorig:Hips", subsurf=2)
    for pn, ang, bn, sp in [("SL", 1.40, "mixamorig:LeftUpLeg", 0.42), ("SR", -1.40, "mixamorig:RightUpLeg", 0.42),
                            ("FL", 0.42, "mixamorig:LeftUpLeg", 0.32), ("FR", -0.42, "mixamorig:RightUpLeg", 0.32),
                            ("BK", math.pi, "mixamorig:Hips", 0.75)]:
        zb = 0.50 if pn == "BK" else 0.62
        w.add_plate(f"YukiSk_{pn}", zb, 0.99, 0.245, 0.178, ang - sp, ang + sp, snow, bn, y_scale=0.84, thick=0.010)
        w.add_plate(f"YukiSkR_{pn}", zb, zb + 0.025, 0.250, 0.244, ang - sp - 0.02, ang + sp + 0.02, crimson, bn, y_scale=0.85, thick=0.008, subsurf=0)

    # Sleek Dark Hair Hood + Iconic Sculpted White & Crimson Kitsune Fox Mask with Tall Pointed Fox Ears!
    w.add_loft("YukiHair", [(1.53, 0.076, 0.084, 0.006), (1.66, 0.104, 0.116, 0.010), (1.78, 0.098, 0.108, 0.012)], navy, "mixamorig:Head", subsurf=2)
    w.add_plate("KitsuneMask", 1.565, 1.755, 0.095, 0.116, -1.25, 1.25, snow, "mixamorig:Head", y_scale=1.12, thick=0.012, y_off=-0.014)
    # Pointed Fox Snout Ridge
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.032, radius2=0.006, depth=0.075,
                                    location=w._s(0, -0.140, 1.638), rotation=(math.radians(-82), 0, 0))
    w.add_obj(bpy.context.active_object, snow, "mixamorig:Head", subsurf=1)
    # Crimson Kitsune Cheek Markings + Tall Pointed Fox Ears!
    for sgn in (-1, 1):
        bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=0.036, radius2=0.004, depth=0.145,
                                        location=w._s(sgn * 0.068, -0.055, 1.815),
                                        rotation=(math.radians(-10), sgn * math.radians(-14), 0))
        ear = bpy.context.active_object
        ear.scale = (0.72, 1.0, 1.0)
        bpy.ops.object.transform_apply(scale=True)
        w.add_obj(ear, snow, "mixamorig:Head", subsurf=1)

        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.020, radius2=0.002, depth=0.105,
                                        location=w._s(sgn * 0.068, -0.070, 1.805),
                                        rotation=(math.radians(-10), sgn * math.radians(-14), 0))
        w.add_obj(bpy.context.active_object, crimson, "mixamorig:Head", subsurf=1)

    return w.finalize_and_export("YukiKitsune.glb")


def run_all_and_stage_lineup():
    clear_scene()
    builders = [
        ("KuroShogun", build_kuro, -2.75),
        ("AkaneKasa", build_akane, -1.65),
        ("KageShinobi", build_kage, -0.55),
        ("RaijinOni", build_raijin, 0.55),
        ("KenshinMonk", build_kenshin, 1.65),
        ("YukiKitsune", build_yuki, 2.75),
    ]
    summary = []
    # Build & export each warrior cleanly at origin (0,0,0), then offset X for a grand 6-warrior lineup render!
    arms = []
    for label, fn, x_slot in builders:
        arm_obj, mesh_obj, path = fn()
        summary.append({
            "name": label,
            "polys": len(mesh_obj.data.polygons),
            "bones": len(arm_obj.data.bones),
            "path": path
        })
        arms.append((arm_obj, x_slot))

    # Position all 6 side-by-side for visual QA lineup render
    for arm_obj, x_slot in arms:
        arm_obj.location.x = x_slot

    # Wide heroic studio camera & 3-point lighting
    scene = bpy.context.scene
    cam_data = bpy.data.cameras.new("LineupCam")
    cam_data.lens = 45
    cam_obj = bpy.data.objects.new("LineupCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, -7.8, 1.45)
    d = Vector((0, 0, 0.96)) - cam_obj.location
    cam_obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam_obj

    def add_light(lname, loc, energy, color, size=4.0):
        ld = bpy.data.lights.new(name=lname, type='AREA')
        ld.energy = energy
        ld.color = color
        ld.size = size
        lo = bpy.data.objects.new(name=lname, object_data=ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        dv = Vector((0, 0, 1.0)) - lo.location
        lo.rotation_euler = dv.to_track_quat('-Z', 'Y').to_euler()

    add_light("Key", (3.5, -5.5, 4.8), 900, (1.0, 0.95, 0.88), 5.0)
    add_light("Rim", (0.0, 5.5, 4.2), 1100, (0.45, 0.82, 1.0), 6.0)
    add_light("Fill", (-4.5, -4.0, 2.2), 420, (1.0, 0.82, 0.68), 5.0)

    if not scene.world:
        scene.world = bpy.data.worlds.new("World")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.035, 0.05, 0.08, 1.0)
        bg.inputs[1].default_value = 0.7

    scene.render.resolution_x = 1600
    scene.render.resolution_y = 760
    scene.render.image_settings.file_format = 'PNG'
    return summary
