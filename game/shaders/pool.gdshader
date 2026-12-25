// A shallow pool of rain water on the ground. level 0 = dry, 1 = full.
shader_type canvas_item;
render_mode unshaded;
uniform sampler2D ripples : filter_linear, repeat_enable;
uniform sampler2D rough : filter_linear, repeat_enable; // makes the edge uneven
uniform float level = 0.0;
uniform float phase = 0.0;
uniform vec2 stretch = vec2(1.0); // so that at is in units of the map
varying vec2 at;
void vertex() { at = VERTEX * stretch; }
void fragment() {
	vec2 q = (UV - 0.5) * 2.0;
	float edge = texture(rough, UV * 0.55 + phase).r * 0.34;
	float d = length(q) + edge - 0.12;
	float k = sqrt(max(level, 0.0001));
	float inside = 1.0 - smoothstep(k * 0.86, k * 0.94, d);
	float mud = (1.0 - smoothstep(k * 0.94, k * 1.06, d)) * step(0.01, level);
	float a = texture(ripples, at / 150.0 + vec2(TIME * 0.05, -TIME * 0.04)).r * texture(ripples, at / 210.0 - vec2(TIME * 0.04, TIME * 0.03)).r;
	// rings of rain drops
	vec2 cell = floor(at / 30.0), in_cell = fract(at / 30.0) - 0.5;
	float r = fract(sin(dot(cell, vec2(12.9, 78.2))) * 43758.5);
	float t = fract(TIME * 1.3 + r);
	float ring = smoothstep(0.05, 0.0, abs(length(in_cell) - t * 0.45)) * (1.0 - t) * step(0.45, r);
	vec3 water = mix(vec3(0.10, 0.17, 0.20), vec3(0.17, 0.27, 0.31), clamp(k - d, 0.0, 1.0)) + vec3(0.55, 0.66, 0.70) * (a * 1.1 + ring * 0.4);
	COLOR = vec4(mix(vec3(0.17, 0.13, 0.08), water, inside), max(mud * 0.5, inside * 0.8));
}
