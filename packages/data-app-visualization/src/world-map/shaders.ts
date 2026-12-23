/** Places a point of the world, laid flat or wrapped around a globe. */
const WORLD_PLACEMENT = `
uniform vec2 u_size;
uniform vec2 u_mapOrigin;
uniform float u_mapScale;
uniform float u_mapWidth;
uniform float u_mapTop;
uniform float u_radius;
uniform bool u_isGlobe;
uniform vec4 u_turn;
out float v_depth;

float projectLatitude(float p) {
  float p2 = p * p;
  float p4 = p2 * p2;
  return p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
}

float getLongitudeScale(float p) {
  float p2 = p * p;
  float p4 = p2 * p2;
  return 0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4));
}

vec2 projectToMap(float longitude, float latitude) {
  return vec2(u_mapWidth * 0.5 + longitude * getLongitudeScale(latitude), u_mapTop - projectLatitude(latitude));
}

vec3 projectToGlobe(float longitude, float latitude) {
  return vec3(cos(latitude) * sin(longitude), sin(latitude), cos(latitude) * cos(longitude));
}

void placeInWorld(vec2 flatPlace, vec3 ground) {
  float turnedZ = ground.x * u_turn.x + ground.z * u_turn.y;
  vec3 globe = vec3(
    ground.x * u_turn.y - ground.z * u_turn.x,
    ground.y * u_turn.w - turnedZ * u_turn.z,
    ground.y * u_turn.z + turnedZ * u_turn.w
  );
  vec2 position = u_isGlobe
    ? u_size * 0.5 + vec2(globe.x, -globe.y) * u_radius
    : u_mapOrigin + flatPlace * u_mapScale;
  v_depth = u_isGlobe ? globe.z : 1.0;
  vec2 clip = position / u_size * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}
`;

/** Countries as shapes, to tell which one each pixel belongs to. */
export const COUNTRY_VERTEX_SHADER = `#version 300 es
precision highp float;
in vec2 a_point;
in uint a_country;
flat out uint v_country;
${WORLD_PLACEMENT}
void main() {
  vec2 place = radians(a_point);
  v_country = a_country;
  placeInWorld(projectToMap(place.x, place.y), projectToGlobe(place.x, place.y));
}`;

export const COUNTRY_FRAGMENT_SHADER = `#version 300 es
precision highp float;
flat in uint v_country;
in float v_depth;
out uint o_country;

void main() {
  if (v_depth <= 0.0) discard;
  o_country = v_country;
}`;

/** The world as one sheet. */
export const SURFACE_VERTEX_SHADER = `#version 300 es
precision highp float;
in vec2 a_uv;
out vec2 v_uv;
out vec2 v_flat;
out vec3 v_ground;
${WORLD_PLACEMENT}
void main() {
  float longitude = radians((a_uv.x - 0.5) * 360.0);
  float latitude = radians((0.5 - a_uv.y) * 180.0);
  v_uv = a_uv;
  v_flat = projectToMap(longitude, latitude);
  v_ground = projectToGlobe(longitude, latitude);
  placeInWorld(v_flat, v_ground);
}`;

export const SURFACE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp usampler2D;
in vec2 v_uv;
in vec2 v_flat;
in vec3 v_ground;
in float v_depth;
uniform usampler2D u_countries;
uniform sampler2D u_states;
uniform bool u_isGlobe;
uniform float u_bottom;
uniform float u_daylight;
uniform vec3 u_sun;
out vec4 o_color;

uniform float u_darkness;
uniform float u_zoom;
// The theme's neutral tones.
uniform vec3 u_sea;
uniform vec3 u_seaEdge;
uniform vec3 u_line;
uniform vec3 u_shade;
uniform vec3 u_background;
// The section's data color.
uniform vec3 u_tone;

/** The color in the light theme, then in the dark one. */
vec3 pick(vec3 light, vec3 dark) {
  return mix(light, dark, u_darkness);
}

/** Lays a color over another, both with premultiplied alpha. */
vec4 cover(vec4 color, vec3 tint, float alpha) {
  return vec4(tint * alpha, alpha) + color * (1.0 - alpha);
}

/**
 * 1 in the middle of a triangular grid of dots, 0 between them. A grid twice as
 * dense has a dot at each of these too, so one can fade into the other.
 */
float getDot(vec2 place, float density) {
  vec2 grid = place * vec2(density, density * 1.1547) + 0.5;
  grid.x += mod(floor(grid.y), 2.0) * 0.5;
  vec2 offset = (fract(grid) - 0.5) * vec2(1.0, 0.866);
  float size = length(offset);
  float blur = max(fwidth(place.x), fwidth(place.y)) * density;
  return mix(smoothstep(0.34 + blur, 0.34 - blur, size), 0.36, smoothstep(0.35, 0.9, blur));
}

/** Dots keep their size on screen: finer ones fade in as the map grows. */
float getDots(vec2 place) {
  float level = log2(u_zoom);
  float density = 46.0 * exp2(floor(level));
  return mix(getDot(place, density), getDot(place, density * 2.0), smoothstep(0.3, 0.7, fract(level)));
}

void main() {
  if (v_depth <= 0.0) discard;
  ivec2 lastPixel = textureSize(u_countries, 0) - 1;
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  uint middle = texelFetch(u_countries, pixel, 0).r;

  // Looking around softens coasts and finds the borders.
  float land = 0.0;
  float border = 0.0;
  vec3 state = vec3(0.0);
  for (int row = -1; row <= 1; row++) {
    for (int column = -1; column <= 1; column++) {
      ivec2 spot = clamp(pixel + ivec2(column, row), ivec2(0), lastPixel);
      uint country = texelFetch(u_countries, spot, 0).r;
      if (country == 0u) continue;
      land += 1.0;
      state += texelFetch(u_states, ivec2(int(country), 0), 0).rgb;
      if (middle != 0u && country != middle) border += 1.0;
    }
  }
  state /= max(land, 1.0);
  land /= 9.0;
  border = min(border / 3.0, 1.0);
  float heat = state.r;
  float isActive = state.g;
  float isLit = state.b;

  vec3 landTint = mix(u_line, u_shade, pick(vec3(0.35), vec3(0.15)));
  vec3 cool = mix(landTint, u_tone, 0.45);
  vec3 hot = u_tone;
  vec3 borderTint = u_background;
  vec3 litTint = u_tone;
  vec3 air = u_line;

  float dots = getDots(v_flat);
  vec3 landColor = mix(landTint, mix(cool, hot, heat), isActive);
  landColor = mix(
    mix(landColor, u_background, (1.0 - dots) * 0.18),
    landColor * mix(0.82, 1.02, dots),
    u_darkness
  );
  landColor = mix(landColor, litTint, isLit * 0.75);
  landColor = mix(landColor, borderTint, border * 0.75);

  float sunHeight = dot(v_ground, u_sun);
  float day = smoothstep(-0.12, 0.18, sunHeight);
  vec3 nightShade = pick(vec3(0.820), vec3(0.680));
  vec3 dayShade = pick(vec3(1.020), vec3(1.300));
  landColor *= mix(vec3(1.0), mix(nightShade, dayShade, day), u_daylight);

  float facing = clamp(v_depth, 0.0, 1.0);
  vec3 sea = mix(u_seaEdge, u_sea, facing * facing);
  sea *= mix(
    vec3(1.0),
    mix(pick(vec3(0.700), vec3(0.600)), pick(vec3(1.030), vec3(1.500)), day),
    u_daylight
  );
  float south = (0.5 - v_uv.y) * 3.141592653589793;
  float poles = smoothstep(u_bottom, u_bottom + 0.4, south) * smoothstep(1.46, 1.2, south);
  vec2 turns = v_uv * vec2(12.0, 6.0);
  vec2 meridians = abs(fract(turns - 0.5) - 0.5) / fwidth(turns);
  float graticule = 1.0 - min(min(meridians.x, meridians.y), 1.0);

  // The panel shows through the flat sea. Light days keep it clear and shade
  // the night, and dark nights keep it clear and light the day.
  vec4 flatSea = mix(
    vec4(u_shade, 1.0) * (1.0 - day) * 0.16,
    vec4(sea, 1.0) * day * 0.5,
    u_darkness
  ) * u_daylight * poles;
  vec4 color = u_isGlobe ? vec4(sea, 1.0) : flatSea;
  color = cover(color, air, graticule * mix(0.16, 0.07, u_darkness));
  color = mix(color, vec4(landColor, 1.0), smoothstep(0.1, 0.75, land));

  // The flat map faces the front everywhere, so it has no rim.
  float rim = pow(1.0 - facing, 3.5);
  color = mix(cover(color, air, rim * 0.3), color + vec4(air * rim * 0.22, 0.0), u_darkness);
  float edge = fwidth(v_depth);
  o_color = color * (u_isGlobe
    ? smoothstep(0.0, edge, v_depth)
    : smoothstep(u_bottom, u_bottom + 0.03, south));
}`;

export const LIGHT_VERTEX_SHADER = `#version 300 es
precision highp float;
in vec2 a_corner;
in vec4 a_light;
in vec2 a_kind;
uniform vec2 u_size;
out vec2 v_offset;
flat out float v_radius;
flat out float v_alpha;
flat out vec2 v_kind;

void main() {
  v_radius = a_light.z;
  v_alpha = a_light.w;
  v_kind = a_kind;
  v_offset = a_corner * (v_radius * 1.9 + 30.0);
  vec2 clip = (a_light.xy + v_offset) / u_size * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

export const LIGHT_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 v_offset;
flat in float v_radius;
flat in float v_alpha;
flat in vec2 v_kind;
out vec4 o_color;

uniform float u_darkness;
uniform vec3 u_air;
uniform vec3 u_tone;

/** Glows add light in the dark, and tint what is around them in the light. */
vec4 shine(vec3 tint, float strength) {
  return vec4(tint, mix(1.0, 0.35, u_darkness)) * strength;
}

void main() {
  float away = length(v_offset) - v_radius;
  float fade = smoothstep(v_radius * 0.9 + 30.0, v_radius * 0.5 + 12.0, away);
  vec4 color;

  // One data color: visitors differ from values by their shape, not their hue.
  vec3 value = mix(u_tone * 0.8, mix(u_tone, vec3(1.0), 0.2), u_darkness);
  vec3 visitor = value;
  float strength = mix(0.7, 1.0, u_darkness);

  if (v_kind.x < 0.5) {
    // A value: a tinted glass disc with a crisp edge, so the land and
    // neighbors show through where bubbles overlap.
    float disc = smoothstep(0.75, -0.75, away);
    float rim = smoothstep(1.6, 0.4, abs(away + 1.0));
    float shade = 0.86 + 0.2 * smoothstep(v_radius, -v_radius, v_offset.y);
    float glow = exp(-max(away, 0.0) / (4.0 + v_radius * 0.22)) * 0.32 * strength;
    vec3 edge = mix(value * 0.8, mix(value, vec3(1.0), 0.45), u_darkness);
    // Lighter in the dark, so the disc stands out from the lit land under it.
    vec3 fill = mix(value, vec3(1.0), 0.3 * u_darkness) * shade;
    vec3 tint = mix(fill, edge, rim);
    float alpha = mix(mix(0.68, 0.6, u_darkness), 1.0, rim);
    color = shine(value, glow) * (1.0 - disc);
    color += vec4(tint * alpha, alpha) * disc;
    // A cluster wears a halo, so it reads as several countries at a glance.
    float halo = smoothstep(1.5, 2.5, away) * smoothstep(7.0, 5.5, away);
    float haloAlpha = mix(0.3, 0.4, u_darkness) * halo * v_kind.y;
    color += vec4(fill * haloAlpha, haloAlpha);
  } else if (v_kind.x < 1.5) {
    // Someone there right now: a star, with a ring that travels away.
    float core = smoothstep(0.75, -0.75, away);
    float glow = exp(-max(away, 0.0) / 5.0) * 0.6 * strength;
    float ring = smoothstep(1.4, 0.0, abs(away - v_kind.y * 24.0)) * (1.0 - v_kind.y);
    color = shine(visitor, glow) + vec4(visitor, 1.0) * ring * 0.8;
    color = mix(color, vec4(mix(visitor, vec3(1.0), u_darkness * 0.8), 1.0), core);
  } else {
    // The air around the globe.
    float glow = exp(-max(away, 0.0) / (v_radius * 0.11)) * 0.16 * strength;
    color = shine(u_air, glow);
  }
  o_color = color * fade * v_alpha;
}`;
