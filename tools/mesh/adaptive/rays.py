# Rays against a triangle mesh in bulk, on every core: Blender's geometry node Raycast, which hits what BVHTree.ray_cast hits.
# Send neighbouring rays together (morton): on a mesh of a million faces, rays in random order take four times as long.
import bpy
import numpy as np

CHUNK = 1 << 21


def morton(v):
    # Keys that sort points, or directions, so that near ones come together: 10 bits an axis, interleaved.
    lo, hi = v.min(0), v.max(0)
    q = ((v - lo) / np.maximum(hi - lo, 1e-9) * 1023).astype(np.uint32)
    for by, mask in ((16, 0x030000FF), (8, 0x0300F00F), (4, 0x030C30C3), (2, 0x09249249)):
        q = (q | q << by) & mask
    return q[:, 0] | q[:, 1] << 1 | q[:, 2] << 2


class Rays:
    # with Rays(obj) as r: r.cast(origins, directions, lengths) -> (face index or -1, distance), in the object's own space.
    def __init__(self, obj):
        self.obj, self.mesh = obj, obj.data
        self.mesh.attributes.new('ray_face', 'INT', 'FACE').data.foreach_set('value', np.arange(len(self.mesh.polygons), dtype=np.int32))
        g = self.group = bpy.data.node_groups.new('rays', 'GeometryNodeTree')
        g.interface.new_socket('in', in_out='INPUT', socket_type='NodeSocketGeometry')
        g.interface.new_socket('out', in_out='OUTPUT', socket_type='NodeSocketGeometry')
        add, link = g.nodes.new, g.links.new

        def named(name, kind):
            n = add('GeometryNodeInputNamedAttribute')
            n.data_type = kind
            n.inputs['Name'].default_value = name
            return n.outputs['Attribute']

        def stored(geometry, name, kind, value):
            n = add('GeometryNodeStoreNamedAttribute')
            n.data_type, n.domain = kind, 'POINT'
            n.inputs['Name'].default_value = name
            link(geometry, n.inputs['Geometry'])
            link(value, n.inputs['Value'])
            return n.outputs['Geometry']

        target, ray, face = add('GeometryNodeObjectInfo'), add('GeometryNodeRaycast'), add('GeometryNodeSwitch')
        target.inputs['Object'].default_value = obj
        target.transform_space = 'ORIGINAL'
        ray.data_type = face.input_type = 'INT'
        ray.inputs['Interpolation'].default_value = 'Nearest'
        link(target.outputs['Geometry'], ray.inputs['Target Geometry'])
        link(named('ray_face', 'INT'), ray.inputs['Attribute'])
        link(named('ray_dir', 'FLOAT_VECTOR'), ray.inputs['Ray Direction'])
        link(named('ray_len', 'FLOAT'), ray.inputs['Ray Length'])
        face.inputs['False'].default_value = -1
        link(ray.outputs['Is Hit'], face.inputs['Switch'])
        link(ray.outputs['Attribute'], face.inputs['True'])
        geometry = stored(add('NodeGroupInput').outputs[0], 'ray_hit', 'INT', face.outputs[0])
        link(stored(geometry, 'ray_dist', 'FLOAT', ray.outputs['Hit Distance']), add('NodeGroupOutput').inputs[0])

    def __enter__(self):
        return self

    def __exit__(self, *_):
        bpy.data.node_groups.remove(self.group)
        self.mesh.attributes.remove(self.mesh.attributes['ray_face'])

    def cast(self, o, d, far):
        far = np.broadcast_to(np.asarray(far, np.float32), len(o))
        hit, dist = np.empty(len(o), np.int32), np.empty(len(o), np.float32)
        for i in range(0, len(o), CHUNK):
            hit[i:i + CHUNK], dist[i:i + CHUNK] = self._cast(o[i:i + CHUNK], d[i:i + CHUNK], far[i:i + CHUNK])
        return hit, dist

    def _cast(self, o, d, far):
        me = bpy.data.meshes.new('rays')
        me.vertices.add(len(o))
        me.vertices.foreach_set('co', np.ascontiguousarray(o, np.float32).ravel())
        me.attributes.new('ray_dir', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.ascontiguousarray(d, np.float32).ravel())
        me.attributes.new('ray_len', 'FLOAT', 'POINT').data.foreach_set('value', np.ascontiguousarray(far))
        obj = bpy.data.objects.new('rays', me)
        bpy.context.scene.collection.objects.link(obj)
        obj.modifiers.new('rays', 'NODES').node_group = self.group
        bpy.context.view_layer.update()
        made = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.attributes
        hit, dist = np.empty(len(o), np.int32), np.empty(len(o), np.float32)
        made['ray_hit'].data.foreach_get('value', hit)
        made['ray_dist'].data.foreach_get('value', dist)
        bpy.data.objects.remove(obj)
        bpy.data.meshes.remove(me)
        return hit, dist
