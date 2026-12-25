// A flag in the wind: the cloth hangs on its left edge and waves more towards the right.
shader_type canvas_item;
uniform vec4 colour : source_color = vec4(1.0);
uniform float phase = 0.0;
uniform int style = 1; // 1 plain, 2 stripes, 3 chequered, 4 star
void fragment() {
	float x = UV.x, room = 0.16; // empty room above and below the cloth for the waves
	float wave = sin(TIME * 5.0 + phase - x * 5.0) * 0.12 * x, slope = -cos(TIME * 5.0 + phase - x * 5.0) * x;
	float y = (UV.y - wave - room) / (1.0 - 2.0 * room), e = fwidth(y) + 0.001;
	vec3 c = colour.rgb;
	if (style == 2) { c = mix(c, vec3(0.93, 0.9, 0.82), step(0.5, fract(y * 2.5))); }
	else if (style == 3) { c = mod(floor(x * 5.0) + floor(y * 3.0), 2.0) < 0.5 ? vec3(0.94) : vec3(0.08); }
	else if (style == 4) {
		vec2 p = vec2((x - 0.42) * 1.7, y - 0.5);
		float a = atan(p.x, -p.y), k = 0.33 * (0.62 + 0.38 * (abs(fract(a / 1.25664 + 0.5) - 0.5) * -2.0 + 1.0));
		c = mix(vec3(1.0, 0.86, 0.35), c, smoothstep(k - 0.03, k + 0.03, length(p)));
	}
	c *= (1.0 + 0.34 * slope);
	c *= 0.86 + 0.14 * smoothstep(0.0, 0.12, x);
	COLOR = vec4(c, colour.a * clamp(y / e + 0.5, 0.0, 1.0) * clamp((1.0 - y) / e + 0.5, 0.0, 1.0));
}
