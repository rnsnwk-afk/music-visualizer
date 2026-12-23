// Небольшая обёртка над WebGL2: программы, холсты в памяти, рисование на весь экран.
export const FULL = `#version 300 es
precision highp float;
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;
export const HEAD = '#version 300 es\nprecision highp float;\nprecision highp sampler2D;\nin vec2 uv;\nout vec4 color;\n';

/** Возвращает помощника или null, если видеокарта не умеет WebGL2. */
export function open(canvas, options = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance', ...options });
  if (!gl) return null;
  gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const blank = gl.createVertexArray();

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  /** Программа с функцией set({имя: значение}): число, массив, текстура или холст из target(). Собирается в фоне, ready говорит, что готова. */
  function program(vertex, fragment) {
    const p = gl.createProgram(), parts = [compile(gl.VERTEX_SHADER, vertex), compile(gl.FRAGMENT_SHADER, fragment)];
    parts.forEach((s) => gl.attachShader(p, s));
    gl.linkProgram(p);
    let uniforms = null;
    function finish() {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(parts.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
      parts.forEach((s) => gl.deleteShader(s));
      uniforms = {};
      let unit = 0;
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const { name, type, size } = gl.getActiveUniform(p, i);
        const at = gl.getUniformLocation(p, name), many = size > 1;
        const sampler = { [gl.SAMPLER_2D]: gl.TEXTURE_2D, [gl.SAMPLER_CUBE]: gl.TEXTURE_CUBE_MAP }[type];
        const slot = sampler ? unit++ : 0;
        uniforms[name.replace('[0]', '')] = sampler
          ? (v) => { gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(sampler, v.texture ?? v); gl.uniform1i(at, slot); }
          : {
              [gl.FLOAT]: (v) => (many ? gl.uniform1fv(at, v) : gl.uniform1f(at, v)), [gl.INT]: (v) => gl.uniform1i(at, v), [gl.UNSIGNED_INT]: (v) => gl.uniform1ui(at, v), [gl.BOOL]: (v) => gl.uniform1i(at, v ? 1 : 0),
              [gl.FLOAT_VEC2]: (v) => gl.uniform2fv(at, v), [gl.FLOAT_VEC3]: (v) => gl.uniform3fv(at, v), [gl.FLOAT_VEC4]: (v) => gl.uniform4fv(at, v),
              [gl.FLOAT_MAT3]: (v) => gl.uniformMatrix3fv(at, false, v), [gl.FLOAT_MAT4]: (v) => gl.uniformMatrix4fv(at, false, v),
            }[type];
      }
    }
    return {
      id: p,
      get ready() { return !!uniforms || !parallel || gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR); },
      set(values) {
        if (!uniforms) finish();
        gl.useProgram(p);
        for (const name in values) uniforms[name]?.(values[name]);
        return this;
      },
    };
  }

  /** Холст в памяти видеокарты. kind: '8' — обычные цвета, '16' — дробные числа, '16r' и '16rg' — один и два канала. */
  function target(width, height, { kind = '8', filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE } = {}) {
    const [inner, format, type] = {
      8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], 16: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], '16r': [gl.R16F, gl.RED, gl.HALF_FLOAT], '16rg': [gl.RG16F, gl.RG, gl.HALF_FLOAT],
    }[kind];
    const texture = gl.createTexture(), frame = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, width, height, 0, format, type, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.clearColor(0, 0, 0, 0);
    if (ok) gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { texture, frame, width, height, ok, px: [1 / width, 1 / height], drop() { gl.deleteTexture(texture); gl.deleteFramebuffer(frame); } };
  }

  /** Пара холстов: из одного читаем, в другой пишем, потом меняем местами. */
  function pair(width, height, options) {
    let a = target(width, height, options), b = target(width, height, options);
    return { get read() { return a; }, get write() { return b; }, get ok() { return a.ok && b.ok; }, width, height, px: a.px, swap() { [a, b] = [b, a]; }, drop() { a.drop(); b.drop(); } };
  }

  /** Куда рисовать дальше: холст из target() или экран. */
  function into(place) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, place?.frame ?? null);
    gl.viewport(0, 0, place?.width ?? canvas.width, place?.height ?? canvas.height);
  }

  /** Закрашивает холст целиком текущей программой. */
  function fill(place) {
    into(place);
    gl.bindVertexArray(blank);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Подгоняет размер под экран. limit не даёт слабому телефону рисовать лишние точки. */
  function fit(limit = 2) {
    const k = Math.min(devicePixelRatio || 1, limit);
    const even = (v) => Math.max(2, Math.round((v * k) / 2) * 2), w = even(canvas.clientWidth), h = even(canvas.clientHeight); // видео требует чётных размеров
    if (canvas.width === w && canvas.height === h) return false;
    canvas.width = w;
    canvas.height = h;
    return true;
  }

  return { gl, program, target, pair, into, fill, fit };
}

/** Прочитать картинку из холста в памяти и сложить в обычный canvas (в памяти строки идут снизу вверх). */
export function toCanvas(gl, place) {
  const { width, height } = place, data = new Uint8Array(width * height * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, place.frame);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d'), image = ctx.createImageData(width, height), row = width * 4;
  for (let y = 0; y < height; y++) image.data.set(data.subarray((height - 1 - y) * row, (height - y) * row), y * row);
  ctx.putImageData(image, 0, 0);
  return c;
}
