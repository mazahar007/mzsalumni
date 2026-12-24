import { NodeIO } from './nd/node_modules/@gltf-transform/core/dist/index.js';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from './nd/node_modules/@gltf-transform/extensions/dist/index.js';
import { PropertyType } from './nd/node_modules/@gltf-transform/core/dist/index.js';
import { quantize, reorder, dedup, prune, weld } from './nd/node_modules/@gltf-transform/functions/dist/index.js';
import { MeshoptEncoder, MeshoptDecoder } from './nd/node_modules/meshoptimizer/index.js';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read('out/raw.glb');
// colour UVs only need millimetres, light UVs need the full 16 bit: keep both as floats but rounded, so they compress well
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) for (const [s, q] of [['TEXCOORD_0', 2048], ['TEXCOORD_1', 65536]]) { const a = p.getAttribute(s); if (!a) continue; const r = a.getArray().map(v => Math.round(v*q)/q); a.setArray(r); }
await doc.transform(dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH] }), weld(), quantize({ pattern: /^(POSITION|NORMAL)$/, quantizePosition: 16, quantizeNormal: 10, quantizationVolume: 'mesh' }), prune({ keepAttributes: true }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write('web/campus.glb', doc);
for (const n of doc.getRoot().listNodes()) if (n.getMesh()) console.log(n.getName(), n.getMesh().listPrimitives().length, n.getMesh().listPrimitives().reduce((a, p) => a + p.getIndices().getCount()/3, 0));
