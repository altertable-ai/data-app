import { BOTTOM_LATITUDE, type Vector, WORLD_MAP_SIZE } from './geography.ts';
import { createCountryMesh } from './mesh.ts';
import {
  COUNTRY_FRAGMENT_SHADER,
  COUNTRY_VERTEX_SHADER,
  LIGHT_FRAGMENT_SHADER,
  LIGHT_VERTEX_SHADER,
  SURFACE_FRAGMENT_SHADER,
  SURFACE_VERTEX_SHADER,
} from './shaders.ts';

/** One more than the largest position of a country. */
export const COUNTRY_STATE_SIZE = 256;

const MESH_COLUMNS = 192;
const MESH_ROWS = 96;

const LIGHT_KINDS = { value: 0, visitor: 1, air: 2 } as const;
const LIGHT_FLOATS = 6;

type LightPlace = { x: number; y: number; radius: number; opacity: number };

export type MapLight = LightPlace &
  (
    | {
        kind: 'value';
        /** How much it holds other countries, from 0 to 1, which rings it. */
        clustered: number;
      }
    | {
        kind: 'visitor';
        /** How far its ring has traveled, from 0 to 1. */
        progress: number;
      }
    | { kind: 'air' }
  );

/** The one detail of each kind, from 0 to 1. */
function getLightDetail(light: MapLight): number {
  switch (light.kind) {
    case 'value':
      return light.clustered;
    case 'visitor':
      return light.progress;
    case 'air':
      return 0;
  }
}

/** Red, green and blue, each from 0 to 1. */
export type MapColor = [number, number, number];

/** The theme's neutral tones for the sea and its lines, which canvases can't read. */
export type MapPalette = {
  sea: MapColor;
  seaEdge: MapColor;
  line: MapColor;
  shade: MapColor;
  background: MapColor;
  tone: MapColor;
};

type MapFrame = {
  isDark: boolean;
  palette: MapPalette;
  size: { width: number; height: number };
  mapOrigin: { x: number; y: number };
  mapScale: number;
  globeRadius: number;
  zoom: number;
  isGlobe: boolean;
  yaw: number;
  pitch: number;
  sun: Vector;
  /** How much day and night show, from 0 to 1. */
  daylight: number;
  /** For each country position: its value, whether it has one, its highlight. */
  countryStates: Uint8Array<ArrayBuffer>;
  lights: MapLight[];
};

type WorldMapGpu = {
  resize: (width: number, height: number) => void;
  draw: (frame: MapFrame) => void;
  /** Whether the GPU is away, so nothing draws until the browser restores it. */
  isLost: () => boolean;
  /** Frees the GPU while the map is away, since browsers allow only a few contexts at once. */
  release: () => void;
  /** Takes the GPU back. The map draws again once the browser restores it. */
  reclaim: () => void;
  destroy: () => void;
};

function createProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string
) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexSource],
    [gl.FRAGMENT_SHADER, fragmentSource],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) continue;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      // A lost context fails too, and comes back with new programs.
      if (!gl.isContextLost()) {
        throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader error');
      }
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);

  const locations = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    uniform: (name: string) => {
      let location = locations.get(name);
      if (location === undefined) {
        location = gl.getUniformLocation(program, name);
        locations.set(name, location);
      }
      return location;
    },
  };
}

function createTexture(gl: WebGL2RenderingContext, unit: number) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

/** One sheet, which the GPU lays flat or wraps around a globe. */
function createMesh() {
  const points: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= MESH_ROWS; row++) {
    for (let column = 0; column <= MESH_COLUMNS; column++) {
      points.push(column / MESH_COLUMNS, row / MESH_ROWS);
      if (row === MESH_ROWS || column === MESH_COLUMNS) continue;
      const corner = row * (MESH_COLUMNS + 1) + column;
      const below = corner + MESH_COLUMNS + 1;
      indices.push(corner, below, corner + 1, corner + 1, below, below + 1);
    }
  }
  return {
    points: new Float32Array(points),
    indices: new Uint16Array(indices),
  };
}

/** Takes a moment to cut, and the map keeps its shape. */
let countryMesh: ReturnType<typeof createCountryMesh> | undefined;

function createScene(gl: WebGL2RenderingContext) {
  const surface = createProgram(
    gl,
    SURFACE_VERTEX_SHADER,
    SURFACE_FRAGMENT_SHADER
  );
  const country = createProgram(
    gl,
    COUNTRY_VERTEX_SHADER,
    COUNTRY_FRAGMENT_SHADER
  );
  const light = createProgram(gl, LIGHT_VERTEX_SHADER, LIGHT_FRAGMENT_SHADER);

  const mesh = createMesh();
  const surfaceArray = gl.createVertexArray();
  gl.bindVertexArray(surfaceArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mesh.points, gl.STATIC_DRAW);
  const uv = gl.getAttribLocation(surface.program, 'a_uv');
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

  countryMesh ??= createCountryMesh();
  const countryIndexCount = countryMesh.indices.length;
  const countryArray = gl.createVertexArray();
  gl.bindVertexArray(countryArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, countryMesh.points, gl.STATIC_DRAW);
  const point = gl.getAttribLocation(country.program, 'a_point');
  gl.enableVertexAttribArray(point);
  gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, countryMesh.countries, gl.STATIC_DRAW);
  const position = gl.getAttribLocation(country.program, 'a_country');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribIPointer(position, 1, gl.UNSIGNED_BYTE, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, countryMesh.indices, gl.STATIC_DRAW);

  const lightArray = gl.createVertexArray();
  gl.bindVertexArray(lightArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW
  );
  const corner = gl.getAttribLocation(light.program, 'a_corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const lightBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, lightBuffer);
  for (const [name, length, start] of [
    ['a_light', 4, 0],
    ['a_kind', 2, 4],
  ] as const) {
    const location = gl.getAttribLocation(light.program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(
      location,
      length,
      gl.FLOAT,
      false,
      LIGHT_FLOATS * Float32Array.BYTES_PER_ELEMENT,
      start * Float32Array.BYTES_PER_ELEMENT
    );
    gl.vertexAttribDivisor(location, 1);
  }

  // Holds the country of each pixel on screen.
  const countryPixels = createTexture(gl, 0);
  const countryTarget = gl.createFramebuffer();
  let targetSize = { width: 0, height: 0 };

  function fitCountryTarget() {
    const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
    if (targetSize.width === width && targetSize.height === height) return;
    targetSize = { width, height };
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.R8UI,
      width,
      height,
      0,
      gl.RED_INTEGER,
      gl.UNSIGNED_BYTE,
      null
    );
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      countryPixels,
      0
    );
  }

  createTexture(gl, 1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  function drawLights(lights: MapLight[], { size, isDark, palette }: MapFrame) {
    if (lights.length === 0) return;
    gl.useProgram(light.program);
    gl.uniform2f(light.uniform('u_size'), size.width, size.height);
    gl.uniform1f(light.uniform('u_darkness'), isDark ? 1 : 0);
    gl.uniform3fv(light.uniform('u_air'), palette.seaEdge);
    gl.uniform3fv(light.uniform('u_tone'), palette.tone);
    gl.bindVertexArray(lightArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, lightBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array(
        lights.flatMap(light => [
          light.x,
          light.y,
          light.radius,
          light.opacity,
          LIGHT_KINDS[light.kind],
          getLightDetail(light),
        ])
      ),
      gl.DYNAMIC_DRAW
    );
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lights.length);
  }

  function setPlacement({ uniform }: typeof surface, frame: MapFrame) {
    gl.uniform2f(uniform('u_size'), frame.size.width, frame.size.height);
    gl.uniform2f(uniform('u_mapOrigin'), frame.mapOrigin.x, frame.mapOrigin.y);
    gl.uniform1f(uniform('u_mapScale'), frame.mapScale);
    gl.uniform1f(uniform('u_mapWidth'), WORLD_MAP_SIZE.width);
    gl.uniform1f(uniform('u_mapTop'), WORLD_MAP_SIZE.top);
    gl.uniform1f(uniform('u_radius'), frame.globeRadius);
    gl.uniform1i(uniform('u_isGlobe'), frame.isGlobe ? 1 : 0);
    gl.uniform4f(
      uniform('u_turn'),
      Math.sin(frame.yaw),
      Math.cos(frame.yaw),
      Math.sin(frame.pitch),
      Math.cos(frame.pitch)
    );
  }

  function drawCountries(frame: MapFrame) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, countryTarget);
    fitCountryTarget();
    gl.clearBufferuiv(gl.COLOR, 0, [0, 0, 0, 0]);
    gl.useProgram(country.program);
    setPlacement(country, frame);
    gl.bindVertexArray(countryArray);
    gl.disable(gl.BLEND);
    gl.drawElements(gl.TRIANGLES, countryIndexCount, gl.UNSIGNED_INT, 0);
    gl.enable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function drawSurface(frame: MapFrame) {
    gl.useProgram(surface.program);
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      COUNTRY_STATE_SIZE,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      frame.countryStates
    );
    const { uniform } = surface;
    gl.uniform1i(uniform('u_countries'), 0);
    gl.uniform1i(uniform('u_states'), 1);
    setPlacement(surface, frame);
    gl.uniform1f(uniform('u_zoom'), frame.zoom);
    gl.uniform1f(uniform('u_darkness'), frame.isDark ? 1 : 0);
    gl.uniform1f(uniform('u_bottom'), BOTTOM_LATITUDE);
    gl.uniform1f(uniform('u_daylight'), frame.daylight);
    gl.uniform3f(uniform('u_sun'), frame.sun.x, frame.sun.y, frame.sun.z);
    gl.uniform3fv(uniform('u_sea'), frame.palette.sea);
    gl.uniform3fv(uniform('u_seaEdge'), frame.palette.seaEdge);
    gl.uniform3fv(uniform('u_line'), frame.palette.line);
    gl.uniform3fv(uniform('u_shade'), frame.palette.shade);
    gl.uniform3fv(uniform('u_background'), frame.palette.background);
    gl.uniform3fv(uniform('u_tone'), frame.palette.tone);
    gl.bindVertexArray(surfaceArray);
    gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
  }

  return (frame: MapFrame) => {
    drawCountries(frame);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (frame.isGlobe) {
      drawLights(
        [
          {
            kind: 'air',
            x: frame.size.width / 2,
            y: frame.size.height / 2,
            radius: frame.globeRadius,
            opacity: 1,
          },
        ],
        frame
      );
    }
    drawSurface(frame);
    drawLights(frame.lights, frame);
  };
}

/** Kept for each context, since a lost one no longer hands it out. */
const contextControls = new WeakMap<
  WebGL2RenderingContext,
  WEBGL_lose_context | null
>();

function getContextControl(gl: WebGL2RenderingContext) {
  if (!contextControls.has(gl)) {
    contextControls.set(gl, gl.getExtension('WEBGL_lose_context'));
  }
  return contextControls.get(gl) ?? null;
}

/** Draws the world with WebGL 2, or returns `null` where there is none. */
export function createWorldMapGpu(
  canvas: HTMLCanvasElement,
  onRestore: () => void
): WorldMapGpu | null {
  const gl = canvas.getContext('webgl2', {
    antialias: true,
    premultipliedAlpha: true,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;
  let drawScene = createScene(gl);
  const contextControl = getContextControl(gl);
  let isReleased = false;

  function handleLoss(event: Event) {
    // Lets the browser bring the context back.
    event.preventDefault();
  }

  function handleRestore() {
    if (!gl) return;
    drawScene = createScene(gl);
    onRestore();
  }

  canvas.addEventListener('webglcontextlost', handleLoss);
  canvas.addEventListener('webglcontextrestored', handleRestore);
  // A map made again on the same canvas may find the context an earlier one released.
  if (gl.isContextLost()) contextControl?.restoreContext();

  return {
    resize(width, height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    },
    draw(frame) {
      if (!gl.isContextLost()) drawScene(frame);
    },
    isLost: () => gl.isContextLost(),
    release() {
      if (isReleased || gl.isContextLost()) return;
      isReleased = true;
      contextControl?.loseContext();
    },
    reclaim() {
      if (!isReleased) return;
      isReleased = false;
      if (gl.isContextLost()) contextControl?.restoreContext();
    },
    destroy() {
      canvas.removeEventListener('webglcontextlost', handleLoss);
      canvas.removeEventListener('webglcontextrestored', handleRestore);
    },
  };
}
