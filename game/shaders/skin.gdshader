// Live skins: one shader draws them on the plain tank, so they need no pictures of their own. Only the player's tank uses it.
// Every skin keeps a good part of the team colour, so nobody is mistaken for the other side.
shader_type canvas_item;
uniform sampler2D mask : filter_linear_mipmap;
uniform vec4 team : source_color = vec4(0.23, 0.5, 0.94, 1.0);
uniform float flash = 0.0;
uniform int style = 1;
uniform vec2 box = vec2(60.0, 46.0); // size of this picture in world units
uniform float seed = 0.0;            // other places for hull, barrel and turret
uniform float wear = 0.0;            // weathered: how long this tank has been out, 0 to 1
uniform float cold = 0.0;            // winter: how much snow has gathered
uniform float heat = 0.0;            // ember: how hot the gun is

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float clouds(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 3.0) * 0.15; }
float line(float d, float w) { return 1.0 - smoothstep(w, w + 0.7, abs(d)); }
// distance to the nearest border between random cells
float cells(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	float a = 9.0, b = 9.0;
	for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
		vec2 g = vec2(float(x), float(y));
		float d = length(g + vec2(hash(i + g), hash(i + g + 31.0)) - f);
		if (d < a) { b = a; a = d; } else if (d < b) { b = d; }
	}
	return b - a;
}

void fragment() {
	vec4 own = COLOR;
	float m = texture(mask, UV).r;
	vec3 t = team.rgb, plain = own.rgb + m * t, glow = vec3(0.0);
	float light = own.r + own.g + own.b + m * 1.5; // how bright this spot is painted
	float paint = smoothstep(0.02, 0.2, m);
	vec2 p = (UV - 0.5) * box, q = p + seed * 37.0;
	vec3 c = plain;
	if (style == 1) { // scratches, bare metal and mud
		float dull = clouds(q * 0.16);
		c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(1.06, 1.0, 0.9), 0.28 + 0.2 * dull);
		float s = smoothstep(0.80, 0.86, noise(vec2(q.x * 0.11 + q.y * 0.5, q.y * 1.5 - q.x * 0.4))) * smoothstep(0.35, 0.6, noise(q * 0.13 + 9.0));
		float chips = smoothstep(0.66, 0.72, noise(q * 0.62)) * smoothstep(0.45, 0.65, noise(q * 0.12 + 4.0));
		c = mix(c, vec3(0.62, 0.6, 0.56) * (0.5 + 0.35 * light), clamp(s + chips * 0.8, 0.0, 0.85) * paint);
		float edge = max(abs(p.x) / box.x, abs(p.y) / box.y) * 2.0;
		float mud = smoothstep(1.02 - wear * 0.62, 1.14 - wear * 0.62, clouds(q * 0.2 + 2.0) * 0.75 + edge * 0.38);
		c = mix(c, vec3(0.30, 0.22, 0.13) * (0.55 + 0.45 * light) * (0.8 + 0.4 * noise(q * 1.3)), mud * 0.88);
	} else if (style == 2) { // conductors on dark paint, with a pulse that runs through
		c = own.rgb + m * t * 0.34;
		vec2 g = q / 6.5, i = floor(g), f = fract(g) - 0.5;
		if (hash(i) < 0.5) { f.x = -f.x; }
		float d = min(abs(length(f - 0.5) - 0.5), abs(length(f + 0.5) - 0.5)) * 6.5;
		float node = (1.0 - smoothstep(0.9, 1.5, length(f) * 6.5)) * step(0.72, hash(i + 5.0));
		float run = 0.45 + 0.55 * pow(0.5 + 0.5 * sin((i.x + i.y) * 0.9 - TIME * 3.2), 3.0);
		glow = (mix(t, vec3(1.0), 0.35) * line(d, 0.35) * run + vec3(0.9, 1.0, 1.0) * node * run) * paint * 1.15;
	} else if (style == 3) { // pale patches, and real snow on cold maps
		float n = clouds(q * 0.12);
		c = mix(plain, own.rgb + m * vec3(0.84, 0.88, 0.93), smoothstep(0.45, 0.49, n));
		c = mix(c, own.rgb + m * vec3(0.50, 0.57, 0.66), smoothstep(0.60, 0.64, n));
		float s = smoothstep(0.80 - cold * 0.29, 0.86 - cold * 0.29, clouds(q * 0.23 + 11.0) + 0.1 * noise(q * 1.4)) * step(0.01, cold);
		c = mix(c, vec3(0.93, 0.96, 1.0) * (0.74 + 0.2 * min(light, 1.2)), s * 0.94);
	} else if (style == 4) { // warning stripes along the edges
		float band = smoothstep(6.6, 7.0, abs(p.y));
		float s = smoothstep(-0.06, 0.06, sin((p.x + abs(p.y)) * 0.72));
		c = mix(plain, own.rgb + m * mix(vec3(0.07, 0.07, 0.06), vec3(0.98, 0.74, 0.08), s), clamp(band, 0.0, 1.0));
	} else if (style == 5) { // charred plates over a fire that grows with every shot
		c = own.rgb + m * (t * 0.42 + vec3(0.02));
		float d = cells(q * 0.115), near = 1.0 - smoothstep(0.0, 0.10 + heat * 0.20, d);
		float live = 0.55 + 0.45 * sin(TIME * 2.4 + noise(q * 0.07) * 12.0);
		glow = mix(vec3(0.85, 0.16, 0.02), vec3(1.0, 0.72, 0.22), near * (0.25 + 0.75 * heat)) * near * paint * (0.32 + 0.24 * live + 1.1 * heat);
	} else if (style == 6) { // a drawing of itself: fine white lines on flat colour
		vec3 flat_ = t * 0.40 + vec3(0.02, 0.05, 0.12);
		c = flat_ * (0.62 + 0.42 * light) * max(paint, 0.55);
		vec2 g = abs(fract(p / 5.0) - 0.5) * 5.0, big = abs(fract(p / 20.0 + 0.5) - 0.5) * 20.0;
		float grid = max(line(2.5 - max(g.x, g.y), 0.05) * 0.16, line(min(big.x, big.y), 0.12) * 0.26);
		float e = 0.62 * smoothstep(0.45, 1.0, length(vec2(dFdx(light), dFdy(light)))) + smoothstep(0.1, 0.5, length(vec2(dFdx(own.a), dFdy(own.a))));
		c = mix(c, vec3(0.86, 0.94, 1.0), clamp(grid + e * 0.85, 0.0, 0.95));
	} else if (style == 7) { // waves of sand blown over the paint
		float n = clouds(vec2(q.x * 0.05, q.y * 0.2)) * 7.0 + q.y * 0.18;
		float s = smoothstep(0.42, 0.5, abs(fract(n) - 0.5) * 2.0);
		c = mix(plain, own.rgb + m * mix(vec3(0.87, 0.70, 0.42), vec3(0.70, 0.50, 0.27), noise(q * 0.9)), s * 0.9);
	} else if (style == 8) { // slow curtains of light on night blue
		c = own.rgb + m * (t * 0.38 + vec3(0.0, 0.01, 0.05));
		float x = q.x * 0.07 + q.y * 0.03, w = clouds(vec2(x * 1.4 + TIME * 0.12, q.y * 0.05 - TIME * 0.09));
		float a = pow(0.5 + 0.5 * sin(w * 15.0 + x * 2.0), 3.0);
		glow = mix(vec3(0.12, 0.95, 0.55), vec3(0.62, 0.30, 1.0), smoothstep(0.35, 0.65, w)) * a * paint * 0.62;
	} else if (style == 9) { // six-sided plates; a few still wear the colour of their side
		vec2 r = vec2(1.0, 1.732), a = mod(q / 8.5, r) - r * 0.5, b = mod(q / 8.5 - r * 0.5, r) - r * 0.5;
		vec2 h = dot(a, a) < dot(b, b) ? a : b, id = q / 8.5 - h;
		float d = 0.5 - max(abs(h.x), dot(abs(h), vec2(0.5, 0.866))), k = hash(floor(id * 2.0 + 0.5));
		c = own.rgb + m * (k < 0.38 ? t : vec3(0.27, 0.29, 0.32) * (0.8 + 0.5 * k));
		c *= 1.0 - 0.55 * (1.0 - smoothstep(0.03, 0.09, d)) * paint;
		glow = vec3(1.0, 0.18, 0.1) * step(0.93, k) * smoothstep(0.30, 0.42, d) * (0.6 + 0.4 * sin(TIME * 2.0 + k * 90.0)) * paint;
	} else if (style == 10) { // deep colour with gold lines and a shine that passes over it
		c = own.rgb + m * t * 0.62;
		vec3 gold = vec3(0.98, 0.78, 0.30) * (0.35 + 0.65 * min(light, 1.2));
		// a branch with leaves along both sides
		float side = abs(p.y) - 9.6, leaf = 0.0;
		float k = floor(p.x / 4.6), up = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
		vec2 l = vec2(p.x - (k + 0.5) * 4.6, side - up * 1.7);
		l = vec2(l.x * 0.82 + l.y * up * 0.57, l.y * 0.82 - l.x * up * 0.57);
		leaf = 1.0 - smoothstep(0.75, 1.2, length(l / vec2(2.7, 1.15)));
		float shine = pow(max(0.0, 1.0 - abs(fract((p.x + p.y) / 160.0 - TIME * 0.22) - 0.5) * 9.0), 2.0);
		c = mix(c, gold, clamp(max(line(side, 0.3), leaf), 0.0, 1.0) * paint);
		c += vec3(1.0, 0.85, 0.5) * shine * 0.34 * paint;
	} else { // storm clouds with lightning inside
		float n = clouds(q * 0.1 + vec2(TIME * 0.10, 0.0)) ;
		c = own.rgb + m * mix(t * 0.75, vec3(0.13, 0.15, 0.21), smoothstep(0.34, 0.60, n));
		float k = floor(TIME * 1.6), on = step(0.55, hash(vec2(k, 3.0))) * exp(-fract(TIME * 1.6) * 6.0);
		float d = q.y - 8.0 * (hash(vec2(k, 1.0)) - 0.5) - (noise(vec2(q.x * 0.35, k)) - 0.5) * 16.0 - seed * 37.0;
		glow = (vec3(0.65, 0.82, 1.0) * line(d, 0.4) * 1.6 + vec3(0.25, 0.35, 0.6) * n) * on * paint;
	}
	c += glow;
	COLOR = vec4(c + (c * 0.8 + 0.25) * flash, own.a);
}
