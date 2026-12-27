import { NodeIO, PropertyType } from './nd/node_modules/@gltf-transform/core/dist/index.js';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from './nd/node_modules/@gltf-transform/extensions/dist/index.js';
import { quantize, reorder, dedup, prune, weld } from './nd/node_modules/@gltf-transform/functions/dist/index.js';
import { MeshoptEncoder } from './nd/node_modules/meshoptimizer/index.js';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read('out/raw.glb');
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) for (const [s, q] of [['TEXCOORD_0', 2048], ['TEXCOORD_1', 65536]]) { const a = p.getAttribute(s); if (a) a.setArray(a.getArray().map(v => Math.round(v*q)/q)); }
await doc.transform(dedup({ propertyTypes: [PropertyType.ACCESSOR] }), weld(), quantize({ pattern: /^(POSITION|NORMAL)$/, quantizePosition: 16, quantizeNormal: 10, quantizationVolume: 'mesh' }), prune({ keepAttributes: true }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write('web/hall.glb', doc);
for (const m of doc.getRoot().listMeshes()) console.log(m.getName(), m.listPrimitives().map(p => p.getMaterial().getName() + ':' + p.getIndices().getCount()/3).join(' '));
