import * as THREE from 'three'

/**
 * Stelle disegnate proceduralmente nel fragment shader: nessuna texture da ingrandire,
 * quindi bordi nitidi a qualsiasi distanza. La dimensione a schermo segue la prospettiva
 * ma resta tra un minimo e un massimo in pixel; avvicinandosi l'alone si ritira e
 * compaiono il bordo e il nucleo (più dettaglio, non più sfocatura).
 *
 * Attributo `state`: 0 normale, 1 selezionata, 2 tra le più simili, 3 professione attuale.
 */
export function starMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uScale: { value: 500 }, // pixel per unità di mondo a distanza 1 (altezza / 2·tan(fov/2))
      uPixelRatio: { value: 1 },
      uWorldSize: { value: 0.34 }, // raggio del disco in unità di mondo
      uMinPx: { value: 2.2 },
      uMaxPx: { value: 26 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute float state;
      uniform float uScale, uPixelRatio, uWorldSize, uMinPx, uMaxPx;
      varying vec3 vColor;
      varying float vState;
      varying float vPx;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float px = clamp(uWorldSize * uScale / -mv.z, uMinPx, uMaxPx);
        if (state > 0.5) px = max(px, 7.0);
        vPx = px;
        vColor = color;
        vState = state;
        // Lo sprite è 3 volte il disco: lascia posto ad alone e anello
        gl_PointSize = px * 3.0 * uPixelRatio;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vState;
      varying float vPx;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0; // 0 al centro, 1 al bordo dello sprite
        float aa = max(fwidth(r), 0.002) * 1.2;
        float disc = 1.0 - smoothstep(0.333 - aa, 0.333 + aa, r);

        // Dettaglio crescente: oltre ~9 px compaiono nucleo luminoso e bordo
        float detail = smoothstep(7.0, 16.0, vPx);
        float rr = r / 0.333;
        vec3 body = mix(vColor, vColor * 0.78, detail * smoothstep(0.2, 1.0, rr));
        body = mix(body, vec3(1.0), detail * 0.55 * (1.0 - smoothstep(0.0, 0.35, rr)));
        float rim = detail * (1.0 - smoothstep(0.0, aa * 2.0, abs(rr - 0.96) * 0.333));

        // Alone: forte da lontano, si ritira avvicinandosi
        float glowAmt = mix(0.55, 0.12, smoothstep(5.0, 22.0, vPx));
        float glow = glowAmt * exp(-pow(r / 0.55, 2.0) * 3.0) * (1.0 - disc);

        vec4 col = vec4(vColor, glow);
        col = mix(col, vec4(body + rim * 0.25, 1.0), disc);

        // Anelli di stato (nitidi): selezionata arancio, simili giallo tenue, attuale verde
        if (vState > 0.5) {
          vec3 ringCol = vState < 1.5 ? vec3(0.96, 0.65, 0.14) : vState < 2.5 ? vec3(0.98, 0.83, 0.48) : vec3(0.56, 0.82, 0.56);
          float w = vState < 1.5 ? 0.07 : 0.045;
          float ring = 1.0 - smoothstep(w - aa, w + aa, abs(r - 0.62));
          col = mix(col, vec4(ringCol, 1.0), ring);
        }
        if (col.a < 0.01) discard;
        gl_FragColor = col;
      }
    `,
  })
}
