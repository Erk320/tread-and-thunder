// Draws every quad of core/src/effects.hpp. One texture and one blend mode, so a whole explosion is one draw call.
// solid = 1 covers what is behind it (smoke), solid = 0 only adds light (sparks).
shader_type canvas_item;
render_mode unshaded, blend_premul_alpha;
uniform sampler2D sheet : filter_linear, repeat_disable;
uniform vec3 daylight = vec3(1.0);
varying flat vec4 info; // kind and three numbers that depend on it
varying flat vec4 tint;

float glow(float d) {
	return d < 0.25 ? mix(1.0, 0.6, d * 4.0) : d < 0.6 ? mix(0.6, 0.16, (d - 0.25) / 0.35) : max(0.0, mix(0.16, 0.0, (d - 0.6) / 0.4));
}
float band(float d, float width) { // a line of that width with a soft edge
	float e = fwidth(d) + 0.0001;
	return clamp((width * 0.5 - abs(d)) / e + 0.5, 0.0, 1.0);
}
vec4 cell(vec2 which, vec2 uv) { return texture(sheet, (which + clamp(uv, 0.01, 0.99)) / vec2(16.0, 3.0)); }

void vertex() {
	info = INSTANCE_CUSTOM;
	tint = COLOR;
}
void fragment() {
	int kind = int(info.x + 0.5);
	vec2 p = UV * 2.0 - 1.0;
	vec3 c = tint.rgb;
	float a = tint.a, solid = 1.0;
	if (kind == 0) {
		a *= glow(length(p)); solid = 0.0;
	} else if (kind == 1) {
		vec4 s = cell(vec2(info.y, 2.0), UV);
		c *= s.rgb * daylight; a *= s.a;
	} else if (kind == 2) {
		vec4 s = cell(vec2(info.z, info.y), UV);
		c = s.rgb; a *= s.a; solid = 0.85;
	} else if (kind == 3) {
		a *= band(length(p) - info.y, info.z);
	} else if (kind == 4) { // a streak: thin tail, bright head
		float k = 1.0 - p.y * p.y;
		c = mix(c, vec3(1.0), UV.x * UV.x * k * 0.7);
		a *= UV.x * k; solid = 0.0;
	} else if (kind == 5) {
		c *= daylight * (p.y < -0.2 ? 1.15 : 0.9);
	} else if (kind == 6) {
		a *= step(abs(p.y), (1.0 - p.x) * 0.5); c *= daylight;
	} else if (kind == 7) {
		float k = 1.0 - abs(p.y);
		c = mix(c, vec3(1.0), smoothstep(0.55, 0.8, k));
		a *= smoothstep(0.0, 0.7, k); solid = 0.0;
	} else if (kind == 8) {
		float ang = atan(p.y, p.x);
		a *= band(length(p) - info.y, info.z) * step(ang < 0.0 ? ang + TAU : ang, info.w);
	} else if (kind == 9) {
		a *= band(p.x - 0.45 + abs(p.y) * 0.9, 0.42); solid = 0.0;
	} else if (kind == 10) {
		c *= daylight * (p.y < -0.1 ? 1.25 : 0.85);
	} else if (kind == 12) { // a flat disc
		float d = length(p);
		a *= clamp((1.0 - d) / (fwidth(d) + 0.0001), 0.0, 1.0);
	} else if (kind == 13) { // a dashed circle: info.w = number of dashes + how far they have turned (0 to 1)
		float part = fract(atan(p.y, p.x) / TAU * floor(info.w) - fract(info.w) + 1.0);
		a *= band(length(p) - info.y, info.z) * smoothstep(0.0, 0.06, part) * (1.0 - smoothstep(0.56, 0.62, part));
	} else { // headlight
		float x = UV.x, y = p.y * 0.3125, r = length(vec2(x, y));
		a *= clamp(1.0 - r, 0.0, 1.0) * (1.0 - smoothstep(0.12, 0.42, abs(atan(y, x + 0.023)))) * (0.4 + 0.6 * min(1.0, x * 10.0));
		solid = 0.0;
	}
	COLOR = vec4(c * a, a * solid);
}
