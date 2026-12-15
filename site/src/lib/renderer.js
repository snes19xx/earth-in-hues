import fragSource from "../shaders/plate.frag?raw";
import vertSource from "../shaders/plate.vert?raw";
import { cloudAlbedo } from "./atmosphere.js";
import { srgbToLinear } from "./codec.js";

export class WebGLUnavailable extends Error {}

const PAPER = [0xfd, 0xfb, 0xf7].map((v) => srgbToLinear(v / 255));
const UNITS = { u_lookup: 0, u_surface: 1, u_clouds: 2, u_aod: 3, u_elevation: 4, u_types: 5, u_zonal: 6, u_direct: 7, u_snow: 8 };
const VIEWS = { surface: 0, atmosphere: 1, space: 2 };
const MODES = { lookup: 0, disk: 1, direct: 2, raw: 3 };

function compile(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertSource], [gl.FRAGMENT_SHADER, fragSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

export function createPlate(canvas) {
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, premultipliedAlpha: false });
  if (!gl) throw new WebGLUnavailable("WebGL2 is not available");
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  const program = compile(gl);
  gl.useProgram(program);
  const loc = (name) => gl.getUniformLocation(program, name);
  const textures = {};

  function texture(name, is3d, setup) {
    const target = is3d ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
    if (textures[name]) gl.deleteTexture(textures[name].tex);
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + UNITS[name]);
    gl.bindTexture(target, tex);
    setup(target);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    textures[name] = { tex, target };
    gl.uniform1i(loc(name), UNITS[name]);
  }

  const filter = (target, linear) => {
    const f = linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, f);
  };

  function image2d(name, source, linear = false) {
    texture(name, false, (t) => {
      if (source.data) gl.texImage2D(t, 0, gl.RGBA8, source.width, source.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, source.data);
      else gl.texImage2D(t, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
      filter(t, linear);
    });
  }

  // layers: ImageBitmaps, or {width, height, layers: [Uint8Array RGBA]}
  function imageArray(name, source) {
    const layers = source.layers ?? source;
    const width = source.width, height = source.height;
    texture(name, true, (t) => {
      gl.texImage3D(t, 0, gl.RGBA8, width, height, layers.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      layers.forEach((layer, i) => gl.texSubImage3D(t, 0, 0, 0, i, width, height, 1, gl.RGBA, gl.UNSIGNED_BYTE, layer));
      filter(t, true);
    });
  }

  function floats(name, data, width, height, channels) {
    texture(name, false, (t) => {
      const [internal, format] = channels === 2 ? [gl.RG32F, gl.RG] : [gl.RGBA32F, gl.RGBA];
      gl.texImage2D(t, 0, internal, width, height, 0, format, gl.FLOAT, data);
      filter(t, false);
    });
  }

  // every sampler needs something bound, even when a mode never reads it
  const blank = { width: 1, height: 1, data: new Uint8Array(4) };
  for (const name of ["u_lookup", "u_elevation", "u_types"]) image2d(name, blank);
  for (const name of ["u_surface", "u_clouds", "u_aod"]) imageArray(name, { width: 1, height: 1, layers: [new Uint8Array(4)] });
  floats("u_zonal", new Float32Array(4), 1, 1, 4);
  floats("u_direct", new Float32Array(4), 1, 1, 4);
  floats("u_snow", new Float32Array(4), 1, 1, 4);

  gl.uniform1f(loc("u_cloudAlbedo"), cloudAlbedo());
  gl.uniform3fv(loc("u_paper"), PAPER);

  const plate = {
    gl,
    width: canvas.width,
    height: canvas.height,
    setLookup(bitmap) {
      image2d("u_lookup", bitmap);
      plate.resize(bitmap.width, bitmap.height);
    },
    resize(width, height) {
      canvas.width = plate.width = width;
      canvas.height = plate.height = height;
    },
    setSurface: (source) => imageArray("u_surface", source.layers ? source : { width: source[0].width, height: source[0].height, layers: source }),
    setClouds: (bitmaps) => imageArray("u_clouds", { width: bitmaps[0].width, height: bitmaps[0].height, layers: bitmaps }),
    setAod: (bitmaps) => imageArray("u_aod", { width: bitmaps[0].width, height: bitmaps[0].height, layers: bitmaps }),
    setElevation: (bitmap) => image2d("u_elevation", bitmap),
    setTypes: (bitmap) => image2d("u_types", bitmap, true),
    setZonal: ({ data, width, height }) => floats("u_zonal", data, width, height, 4),
    // simulated snow cover per (band, month) in .r, and the snow colour, for the climate level
    setSnow: ({ data, width, height }, rgb) => {
      floats("u_snow", data, width, height, 4);
      gl.uniform3fv(loc("u_snowColour"), rgb);
    },

    draw(state) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, plate.width, plate.height);
      gl.uniform1i(loc("u_mode"), MODES[state.mode]);
      gl.uniform1i(loc("u_month"), state.month ?? 0);
      gl.uniform1i(loc("u_level"), { paint: 0, coupled: 1, climate: 2 }[state.level ?? "coupled"]);
      gl.uniform1i(loc("u_view"), VIEWS[state.view ?? "space"]);
      gl.uniform1i(loc("u_today"), state.world === "today" ? 1 : 0);
      gl.uniform1i(loc("u_flatDem"), state.world === "ocean" && state.level !== "paint" ? 1 : 0);
      gl.uniform1i(loc("u_clean"), state.type ? 0 : 1);
      const [cols, rows] = state.panels ?? [0, 0];
      gl.uniform2i(loc("u_panels"), cols, rows);
      gl.uniform1i(loc("u_ghost"), state.ghost ? 1 : 0);
      gl.uniform1i(loc("u_linearOut"), 0);
      const t = state.type ?? { angstrom: 1, ssa: 1, g: 0.7 };
      gl.uniform3f(loc("u_type"), t.angstrom, t.ssa, t.g);
      const [lon, lat] = state.centre ?? [0, 0];
      gl.uniform2f(loc("u_centre"), (lon * Math.PI) / 180, (lat * Math.PI) / 180);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },

    /** Test hook: runs the shader maths on raw samples and returns linear RGBA floats. */
    drawDirect(rows, n, view) {
      if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("float render targets unavailable");
      floats("u_direct", rows, n, 3, 4);
      const target = gl.createTexture();
      gl.activeTexture(gl.TEXTURE15);
      gl.bindTexture(gl.TEXTURE_2D, target);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, n, 1, 0, gl.RGBA, gl.FLOAT, null);
      filter(gl.TEXTURE_2D, false);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
      gl.viewport(0, 0, n, 1);
      gl.uniform1i(loc("u_mode"), MODES.direct);
      gl.uniform1i(loc("u_view"), VIEWS[view]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const out = new Float32Array(4 * n);
      gl.readPixels(0, 0, n, 1, gl.RGBA, gl.FLOAT, out);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fb);
      gl.deleteTexture(target);
      return out;
    },

    /** RGBA bytes at canvas pixel (x, y), y counted from the top. */
    read(x, y) {
      const px = new Uint8Array(4);
      gl.readPixels(x, plate.height - 1 - y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return [...px];
    },
  };
  return plate;
}
