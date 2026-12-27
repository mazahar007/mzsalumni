import * as THREE from 'three';

/* photographic tone curve: AgX (soft highlights, no neon colours) with a little more contrast */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { vec3 c = AgXToneMapping( color ); c = pow( c, vec3( 1.28 ) ) * 1.10; float l = dot( c, vec3( .2126, .7152, .0722 ) ); return clamp( mix( vec3( l ), c, 1.13 ), 0., 1. ); }');
