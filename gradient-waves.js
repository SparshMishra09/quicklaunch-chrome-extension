// GradientWaves - WebGL Background Animation
// Inspired by React Bits GradientWaves component
// Vanilla JavaScript implementation for Chrome extension

class GradientWaves {
  constructor(container, options = {}) {
    this.container = container;
    this.options = {
      horizonColor: options.horizonColor || '#5227FF',
      waveColor: options.waveColor || '#FF9FFC',
      crestColor: options.crestColor || '#FFFFFF',
      speed: options.speed || 0.4,
      amplitude: options.amplitude || 2.5,
      waveScale: options.waveScale || 0.6,
      waveRatio: options.waveRatio || 0.9,
      swell: options.swell || 35,
      turbulence: options.turbulence || 20,
      tilt: options.tilt || 1.11,
      zoom: options.zoom || 1.0,
      height: options.height || 5.5,
      fogDepth: options.fogDepth || 15,
      detail: options.detail || 'medium',
      brightness: options.brightness || 1.0,
      opacity: options.opacity || 1.0,
      mouseInteraction: options.mouseInteraction !== false,
      parallaxStrength: options.parallaxStrength || 0.5,
      grain: options.grain !== false,
      grainIntensity: options.grainIntensity || 0.05
    };

    this.mouse = { x: 0.5, y: 0.5 };
    this.targetMouse = { x: 0.5, y: 0.5 };
    this.isVisible = true;
    this.isPageVisible = true;
    this.raf = 0;
    this.t0 = performance.now();

    this.init();
  }

  hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!result) return [1, 1, 1];
    return [
      parseInt(result[1], 16) / 255,
      parseInt(result[2], 16) / 255,
      parseInt(result[3], 16) / 255
    ];
  }

  detailToSteps(detail) {
    if (detail === 'low') return 40.0;
    if (detail === 'high') return 110.0;
    return 70.0;
  }

  createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  createProgram(gl, vertexShader, fragmentShader) {
    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(program));
      return null;
    }
    return program;
  }

  init() {
    // Create canvas
    this.canvas = document.createElement('canvas');
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    this.canvas.style.position = 'absolute';
    this.canvas.style.top = '0';
    this.canvas.style.left = '0';
    this.canvas.style.zIndex = '-1';
    this.container.insertBefore(this.canvas, this.container.firstChild);

    // Initialize WebGL
    this.gl = this.canvas.getContext('webgl2', {
      alpha: false,
      premultipliedAlpha: false,
      antialias: false,
      preserveDrawingBuffer: false
    });

    if (!this.gl) {
      console.warn('WebGL 2 not supported, using fallback gradient');
      this.setupFallbackGradient();
      return;
    }

    const gl = this.gl;
    gl.clearColor(0.05, 0.02, 0.1, 1.0);  // Dark purple background

    // Create shaders
    const vertexShader = this.createShader(gl, gl.VERTEX_SHADER, `#version 300 es
      in vec2 position;
      void main() {
        gl_Position = vec4(position, 0.0, 1.0);
      }
    `);

    const fragmentShader = this.createShader(gl, gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      uniform vec2 iResolution;
      uniform float iTime;
      uniform float uSpeed;
      uniform float uAmplitude;
      uniform float uWaveScale;
      uniform float uWaveRatio;
      uniform float uSwell;
      uniform float uTurbulence;
      uniform float uTilt;
      uniform float uZoom;
      uniform float uHeight;
      uniform float uFogDepth;
      uniform float uSteps;
      uniform float uBrightness;
      uniform float uOpacity;
      uniform float uGrain;
      uniform float uGrainIntensity;
      uniform vec2 uMouse;
      uniform float uParallax;
      uniform bool uEnableMouse;
      uniform vec3 uHorizonColor;
      uniform vec3 uWaveColor;
      uniform vec3 uCrestColor;
      out vec4 fragColor;

      const float MAX_DIST = 20000.0;

      float hash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float plasma(vec3 r, vec2 freq, vec4 tc) {
        float mx = r.x + tc.x;
        mx += uSwell * sin((r.y + mx) / 20.0 + tc.y);
        float my = r.y - tc.z;
        my += uTurbulence * cos(r.x / 23.0 + tc.w);
        return r.z - (sin(mx * freq.x) * uAmplitude + sin(my * freq.y) * uAmplitude + uHeight);
      }

      float raymarch(vec3 pos, vec3 dir, vec2 freq, vec4 tc) {
        float dist = 0.0;
        for (int i = 0; i < 128; i++) {
          if (float(i) >= uSteps) break;
          float dscene = plasma(pos + dist * dir, freq, tc);
          if (abs(dscene) < 0.1) break;
          dist += 0.9 * dscene;
          if (!(abs(dist) < MAX_DIST)) return MAX_DIST;
        }
        return dist;
      }

      void main() {
        float T = iTime * uSpeed;
        vec2 freq = vec2(uWaveScale / 7.0, (uWaveScale * uWaveRatio) / 3.0);
        vec4 tc = vec4(T / 0.130, T / 0.810, T / 0.200, T / 0.710);
        float c, s;
        float vfov = (3.14159 / 2.3) / max(uZoom, 0.05);
        vec3 cam = vec3(0.0, 0.0, 30.0);
        vec2 uv = (gl_FragCoord.xy / iResolution.xy) - 0.5;
        uv.x *= iResolution.x / iResolution.y;
        uv.y *= -1.0;

        vec3 dir = vec3(0.0, 0.0, -1.0);
        float ulen = length(uv);
        float xrot = vfov * ulen;
        c = cos(xrot); s = sin(xrot);
        dir = mat3(1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c) * dir;
        vec2 nuv = ulen > 1e-5 ? uv / ulen : vec2(1.0, 0.0);
        c = nuv.x; s = nuv.y;
        dir = mat3(c, -s, 0.0, s, c, 0.0, 0.0, 0.0, 1.0) * dir;
        c = cos(uTilt); s = sin(uTilt);
        dir = mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c) * dir;

        if (uEnableMouse) {
          float yaw = (uMouse.x - 0.5) * uParallax * 0.4;
          float pitch = (uMouse.y - 0.5) * uParallax * 0.4;
          c = cos(yaw); s = sin(yaw);
          dir = mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c) * dir;
          c = cos(pitch); s = sin(pitch);
          dir = mat3(1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c) * dir;
        }

        float dist = raymarch(cam, dir, freq, tc);
        vec3 pos = cam + dist * dir;

        float t = clamp(uFogDepth / max(dist, 0.001), 0.0, 1.0);
        vec3 body = mix(uWaveColor, uCrestColor, clamp(pos.z * 0.08 + 0.5, 0.0, 1.0));
        vec3 col = mix(uHorizonColor, body, t);
        col *= uBrightness;
        col = clamp(col, 0.0, 1.0);

        float alpha = clamp(t, 0.0, 1.0) * uOpacity;
        if (uGrain > 0.5) {
          float g = hash21(gl_FragCoord.xy + mod(iTime, 64.0) * 11.0);
          alpha += (g - 0.5) * uGrainIntensity;
        }
        alpha = clamp(alpha, 0.0, 1.0);
        fragColor = vec4(col * alpha, alpha);
      }
    `);

    if (!vertexShader || !fragmentShader) {
      console.error('Shader compilation failed');
      this.setupFallbackGradient();
      return;
    }

    this.program = this.createProgram(gl, vertexShader, fragmentShader);
    if (!this.program) {
      console.error('Program linking failed');
      this.setupFallbackGradient();
      return;
    }

    // Create geometry
    const vertices = new Float32Array([
      -1, -1,
       1, -1,
      -1,  1,
       1,  1
    ]);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    const positionLocation = gl.getAttribLocation(this.program, 'position');
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    // Set uniforms
    this.uniforms = {
      iTime: gl.getUniformLocation(this.program, 'iTime'),
      iResolution: gl.getUniformLocation(this.program, 'iResolution'),
      uSpeed: gl.getUniformLocation(this.program, 'uSpeed'),
      uAmplitude: gl.getUniformLocation(this.program, 'uAmplitude'),
      uWaveScale: gl.getUniformLocation(this.program, 'uWaveScale'),
      uWaveRatio: gl.getUniformLocation(this.program, 'uWaveRatio'),
      uSwell: gl.getUniformLocation(this.program, 'uSwell'),
      uTurbulence: gl.getUniformLocation(this.program, 'uTurbulence'),
      uTilt: gl.getUniformLocation(this.program, 'uTilt'),
      uZoom: gl.getUniformLocation(this.program, 'uZoom'),
      uHeight: gl.getUniformLocation(this.program, 'uHeight'),
      uFogDepth: gl.getUniformLocation(this.program, 'uFogDepth'),
      uSteps: gl.getUniformLocation(this.program, 'uSteps'),
      uBrightness: gl.getUniformLocation(this.program, 'uBrightness'),
      uOpacity: gl.getUniformLocation(this.program, 'uOpacity'),
      uGrain: gl.getUniformLocation(this.program, 'uGrain'),
      uGrainIntensity: gl.getUniformLocation(this.program, 'uGrainIntensity'),
      uMouse: gl.getUniformLocation(this.program, 'uMouse'),
      uParallax: gl.getUniformLocation(this.program, 'uParallax'),
      uEnableMouse: gl.getUniformLocation(this.program, 'uEnableMouse'),
      uHorizonColor: gl.getUniformLocation(this.program, 'uHorizonColor'),
      uWaveColor: gl.getUniformLocation(this.program, 'uWaveColor'),
      uCrestColor: gl.getUniformLocation(this.program, 'uCrestColor')
    };

    // Set initial values
    const hc = this.hexToRgb(this.options.horizonColor);
    const wc = this.hexToRgb(this.options.waveColor);
    const cc = this.hexToRgb(this.options.crestColor);

    gl.useProgram(this.program);
    gl.uniform3f(this.uniforms.uHorizonColor, hc[0], hc[1], hc[2]);
    gl.uniform3f(this.uniforms.uWaveColor, wc[0], wc[1], wc[2]);
    gl.uniform3f(this.uniforms.uCrestColor, cc[0], cc[1], cc[2]);
    gl.uniform1f(this.uniforms.uSpeed, this.options.speed);
    gl.uniform1f(this.uniforms.uAmplitude, this.options.amplitude);
    gl.uniform1f(this.uniforms.uWaveScale, this.options.waveScale);
    gl.uniform1f(this.uniforms.uWaveRatio, this.options.waveRatio);
    gl.uniform1f(this.uniforms.uSwell, this.options.swell);
    gl.uniform1f(this.uniforms.uTurbulence, this.options.turbulence);
    gl.uniform1f(this.uniforms.uTilt, this.options.tilt);
    gl.uniform1f(this.uniforms.uZoom, this.options.zoom);
    gl.uniform1f(this.uniforms.uHeight, this.options.height);
    gl.uniform1f(this.uniforms.uFogDepth, this.options.fogDepth);
    gl.uniform1f(this.uniforms.uSteps, this.detailToSteps(this.options.detail));
    gl.uniform1f(this.uniforms.uBrightness, this.options.brightness);
    gl.uniform1f(this.uniforms.uOpacity, this.options.opacity);
    gl.uniform1f(this.uniforms.uGrain, this.options.grain ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uGrainIntensity, this.options.grainIntensity);
    gl.uniform1f(this.uniforms.uParallax, this.options.parallaxStrength);
    gl.uniform1i(this.uniforms.uEnableMouse, this.options.mouseInteraction);

    // Setup event listeners
    this.setupEventListeners();

    // Setup resize observer
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);

    // Initial resize
    this.resize();

    // Start animation
    this.animate();
  }

  setupEventListeners() {
    // Mouse movement
    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.targetMouse.x = (e.clientX - rect.left) / rect.width;
      this.targetMouse.y = 1.0 - (e.clientY - rect.top) / rect.height;
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.targetMouse.x = 0.5;
      this.targetMouse.y = 0.5;
    });

    // Visibility change
    document.addEventListener('visibilitychange', () => {
      this.isPageVisible = !document.hidden;
      if (this.isPageVisible && this.isVisible) {
        this.animate();
      }
    });

    // Intersection observer for performance
    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        this.isVisible = entries[0].isIntersecting;
        if (this.isVisible && this.isPageVisible) {
          this.animate();
        }
      },
      { threshold: 0 }
    );

    this.intersectionObserver.observe(this.container);
  }

  resize() {
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));

    this.canvas.width = width;
    this.canvas.height = height;

    if (this.gl) {
      this.gl.viewport(0, 0, width, height);
      this.gl.uniform2f(this.uniforms.iResolution, width, height);
    }
  }

  animate() {
    if (!this.isVisible || !this.isPageVisible) return;

    const gl = this.gl;
    if (!gl) return;

    // Smooth mouse interpolation
    this.mouse.x += 0.05 * (this.targetMouse.x - this.mouse.x);
    this.mouse.y += 0.05 * (this.targetMouse.y - this.mouse.y);

    // Update time
    const time = (performance.now() - this.t0) * 0.001;
    gl.uniform1f(this.uniforms.iTime, time);
    gl.uniform2f(this.uniforms.uMouse, this.mouse.x, this.mouse.y);

    // Render
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    this.raf = requestAnimationFrame(() => this.animate());
  }

  setupFallbackGradient() {
    // Fallback to CSS gradient if WebGL fails
    this.canvas.style.background = 'linear-gradient(135deg, #5227FF 0%, #FF9FFC 100%)';
    this.canvas.style.backgroundSize = '400% 400%';
    this.canvas.style.animation = 'gradientShift 15s ease infinite';
    
    // Add keyframes if not already present
    if (!document.getElementById('fallback-gradient-style')) {
      const style = document.createElement('style');
      style.id = 'fallback-gradient-style';
      style.textContent = `
        @keyframes gradientShift {
          0%, 100% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
        }
      `;
      document.head.appendChild(style);
    }
  }

  destroy() {
    if (this.raf) {
      cancelAnimationFrame(this.raf);
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
    if (this.intersectionObserver) {
      this.intersectionObserver.disconnect();
    }
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
    if (this.gl) {
      this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }
}

// Export for use in newtab.js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = GradientWaves;
}